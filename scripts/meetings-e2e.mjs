import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import pg from 'pg'

// Roll back this fixture before running the normal fresh-install path in the disposable test database.
export async function checkMigration(connectionString) {
  const db = new pg.Client({ connectionString })
  await db.connect()
  const apply = async name => db.query(await readFile('db/migrations/' + name + '.sql','utf8'))
  try {
    await db.query('BEGIN')
    await apply('001-accounts')
    await apply('002-workspace')
    await db.query(`
      INSERT INTO members(email,name,password_hash) VALUES ('demo@example.test','Test','unused');
      INSERT INTO clients(name) VALUES ('Existing client');
      INSERT INTO activity(resource,record_id,version,member_id,fields)
        SELECT 'clients',c.id,1,m.id,'{name}' FROM clients c CROSS JOIN members m;
      INSERT INTO contacts(name,client_id,email) SELECT 'Lou',id,'lou@example.test' FROM clients;
      INSERT INTO tasks(title,client_id,contact_id) SELECT 'Call back',client_id,id FROM contacts;`)
    const old = (await db.query('SELECT id FROM clients')).rows[0].id
    await apply('003-directory')
    await apply('004-meetings')
    const migrated = await db.query(`SELECT o.id FROM organizations o JOIN clients c USING(id)
      JOIN contacts p ON p.organization_id=o.id JOIN tasks t ON t.contact_id=p.id AND t.client_id=o.id
      JOIN activity a ON a.record_id=o.id AND a.resource='organizations'
      JOIN contact_emails e ON e.contact_id=p.id AND e.email=p.email`)
    assert.deepEqual(migrated.rows,[{ id: old }])
    assert.equal((await db.query('SELECT id FROM organizations')).rowCount,1)
    console.log('✓ Migration preserves existing contacts, tasks and history without duplicates')
  } finally {
    await db.query('ROLLBACK')
    await db.end()
  }
}

function silence() {
  const bytes = Buffer.alloc(44 + 4 * 8000,128)
  bytes.write('RIFF',0)
  bytes.writeUInt32LE(bytes.length - 8,4)
  bytes.write('WAVEfmt ',8)
  bytes.writeUInt32LE(16,16)
  bytes.writeUInt16LE(1,20)
  bytes.writeUInt16LE(1,22)
  bytes.writeUInt32LE(8000,24)
  bytes.writeUInt32LE(8000,28)
  bytes.writeUInt16LE(1,32)
  bytes.writeUInt16LE(8,34)
  bytes.write('data',36)
  bytes.writeUInt32LE(bytes.length - 44,40)
  return bytes
}

// A synthetic three-frame clip avoids committing any real recording or requiring a codec tool.
async function clip(page) {
  const values = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 160
    canvas.height = 90
    const context = canvas.getContext('2d')
    const stream = canvas.captureStream(10)
    const recorder = new MediaRecorder(stream,{ mimeType:'video/webm;codecs=vp8' })
    const data = new Promise(resolve => { recorder.ondataavailable = e => resolve(e.data) })
    recorder.start()
    for (const color of ['teal','blue','green']) {
      context.fillStyle = color
      context.fillRect(0,0,canvas.width,canvas.height)
      await new Promise(resolve => setTimeout(resolve,150))
    }
    recorder.stop()
    const result = await data
    stream.getTracks().forEach(track => track.stop())
    return Array.from(new Uint8Array(await result.arrayBuffer()))
  })
  return Buffer.from(values)
}

export async function testMeetings({ page, origin, api, read, asAgent, docs, readonly, skill, temp, me, client, task }) {
  const button = name => page.getByRole('button',{ name,exact:true })
  const field = name => page.getByLabel(name,{ exact:true })
  const link = name => page.getByRole('link',{ name,exact:true })
  const tab = name => page.getByRole('tab',{ name,exact:true })
  const visit = async path => {
    await page.goto(origin + path)
    await page.waitForLoadState('load')
  }
  const mobile = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),true)
  const upload = async (name,data) => {
    const file = join(temp,name)
    await writeFile(file,data)
    return skill('POST','/meetings/attachments','--file',file)
  }
  const send = async (method,path,data) => {
    const file = join(temp,'body.json')
    await writeFile(file,JSON.stringify(data))
    return skill(method,path,'--json',file)
  }
  assert.equal(docs.paths['/meetings'].post['x-agent-scope'],'write')
  assert.equal(readonly.paths['/meetings'].post,undefined)
  await api('v1/meetings',{ method:'POST',token:read,body:{title:'Test'},status:403 })
  const partner = await asAgent('organizations','POST',{
    name:'Indigo Studio',email:'studio@example.test',secondary_emails:['team@example.test'],
    phone:'0123456789',secondary_phones:['0987654321'],notes:'**Priority**',
  },201)
  assert.equal(partner.is_client,false)
  assert.equal((await asAgent('clients?q=Indigo')).total,0)
  assert.equal((await asAgent('organizations?q=0987654321&is_client=false')).total,1)
  const person = await asAgent('contacts','POST',{
    name:'Camille Test',role:'Director of operations and business development',
    organization_id:partner.id,email:'camille@example.test',secondary_emails:['secondary@example.test'],
  },201)
  assert.equal(person.client_id,null)
  await asAgent('contacts','POST',{ name:'Other',email:'Secondary@example.test' },409)
  assert.equal((await asAgent('contacts?q=secondary')).items[0].id,person.id)
  await link('Contacts').click()
  await link(person.name).waitFor()
  await mobile()
  await button('New contact').click()
  const modal = page.getByRole('dialog')
  await modal.getByLabel('Name',{exact:false}).fill('Independent contact')
  await field('Email').fill('solo@example.test')
  await button('Add email').click()
  await field('Email 2').fill('extra@example.test')
  await button('Add phone').click()
  await button('Remove Phone 2').click()
  await button('Create').click()
  await link('Independent contact').waitFor()
  const independent = (await asAgent('contacts?q=extra')).items[0]
  assert.equal(independent.organization_id,null)
  assert.deepEqual(independent.secondary_emails,['extra@example.test'])
  await mobile()
  await page.setViewportSize({ width:1280,height:840 })
  await tab('Organizations').click()
  await link(partner.name).click()
  await page.locator('strong').filter({ hasText:'Priority' }).first().waitFor()
  const first = await asAgent('meetings','POST',{
    title:'First meeting', occurred_on:'2027-01-03', start_time:'15:45', kind:'call', contact_ids:[person.id],
  },201)
  const related = page.getByRole('list',{ name:'Recent meetings' })
  await related.getByText(first.title).waitFor()
  await button('Add to clients').click()
  await page.waitForURL('**/clients/' + partner.id)
  assert.equal((await asAgent('clients/' + partner.id)).contact_count,1)
  assert.equal((await asAgent('contacts/' + person.id)).client_id,partner.id)
  assert.equal((await asAgent('clients/' + partner.id + '/activity')).length,2)
  assert.equal((await asAgent('organizations?q=Indigo')).total,1)
  await asAgent('organizations/' + partner.id + '/client','POST',{ version:partner.version },409)
  await asAgent('contacts/' + person.id,'PATCH',{ version:person.version,organization_id:client.id })
  const edited = await asAgent('meetings/' + first.id,'PATCH',{ version:first.version,contact_ids:[person.id],notes:'Follow-up' })
  assert.equal(edited.contacts[0].organization_id,partner.id)
  assert.deepEqual(edited.organizations.map(o => o.id),[partner.id])
  assert.equal((await asAgent('meetings?client_id=' + partner.id)).total,1)
  await asAgent('meetings/' + first.id,'PATCH',{ version:first.version,notes:'Too late' },409)
  await asAgent('meetings/' + first.id,'PATCH',{ version:edited.version,task_ids:[randomUUID()] },422)
  assert.equal((await asAgent('meetings/' + first.id + '/activity')).length,2)
  await asAgent('meetings/' + first.id,'PATCH',{ version:edited.version,contact_ids:[],organization_ids:[client.id] })
  await related.getByText(first.title).waitFor({ state:'hidden' })
  assert.equal((await asAgent('meetings?client_id=' + partner.id)).total,0)
  console.log('✓ Directory, client conversion, additional details, history and live updates to previously linked records')

  const wav = silence()
  const audio = await upload('interview.wav',wav)
  const other = await upload('other.webm',await clip(page))
  assert.equal(other.content_type,'video/webm')
  const srt = await upload('interview.srt','1\n00:00:00,000 --> 00:00:01,000\nCamille: Hello\n\n2\n00:00:01,000 --> 00:00:03,000\nAlex: Unique proposal\n')
  const download = 'v1/inline/attachments/' + audio.id
  await api(download,{ token:read,status:404 })
  const meeting = await send('POST','/meetings',{
    title:'December interview',occurred_on:'2027-12-01',notes:'## Decision\nReview the contract',
    organization_ids:[partner.id],contact_ids:[person.id],task_ids:[task.id],participant_ids:[me.member.id],
    attachment_ids:[audio.id,other.id,srt.id],
  })
  const path = 'meetings/' + meeting.id
  assert.equal(meeting.organizations.length,3)
  assert.equal((await asAgent('meetings?task_id=' + task.id)).total,1)
  assert.equal((await asAgent('meetings?participant_id=' + me.member.id)).total,1)
  assert.equal((await asAgent('meetings?q=proposal')).items[0].id,meeting.id)
  const results = await asAgent('search?q=proposal')
  assert.ok(results.some(result => result.id === meeting.id))
  assert.ok((await asAgent('meetings/options')).participants.some(user => user.id === me.member.id))
  assert.equal((await asAgent(download.slice(3) + '?mode=metadata')).size_bytes,wav.length)
  const part = await api(download + '?mode=media',{ token:read,headers:{ range:'bytes=5-11' },status:206 })
  assert.equal(part.headers.get('content-range'),'bytes 5-11/' + wav.length)
  assert.equal(part.headers.get('content-type'),'audio/wav')
  assert.deepEqual(Buffer.from(await part.arrayBuffer()),wav.subarray(5,12))
  await api(download + '?mode=media',{ token:read,headers:{ range:'bytes=500000-' },status:416 })
  await api('v1/inline/attachments/' + srt.id + '?mode=media',{ token:read,status:415 })
  assert.deepEqual(Buffer.from(await (await api(download,{ token:read })).arrayBuffer()),wav)
  await related.getByText(meeting.title).click()
  await page.getByRole('heading',{ name:'Decision' }).waitFor()
  await tab('Transcript').click()
  await button('Play from 00:01').click()
  await page.waitForFunction(() => document.querySelector('audio')?.currentTime >= 1)
  await button('Follow playback').click()
  await field('Search transcript').fill('proposal')
  await page.getByText('1 match',{ exact:true }).waitFor()
  await button('Plain text').click()
  await page.getByText(/00:00:01,000 -->/).waitFor()
  await field('Select a recording').selectOption(other.id)
  await page.getByText(/belongs to a different recording/).waitFor()
  await page.waitForFunction(() => document.querySelector('video')?.videoWidth === 160)
  await page.locator('video').evaluate(video => video.play())
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0)
  await field('Select a recording').selectOption(audio.id)
  console.log('✓ Attachments, HTTP ranges, downloads, audio and video playback with synchronized SRT cues')

  await field('Add a comment').fill('Feedback from @Camille')
  await page.getByRole('button',{name:/Camille Test.*Person/}).click()
  await button('Post comment').click()
  await link('@Camille Test').waitFor()
  const comments = path + '/comments'
  const [root] = await asAgent(comments)
  await asAgent(comments + '/' + root.id,'DELETE',{version:root.version},403)
  const note = await upload('precision.txt','Clarification')
  const reply = await asAgent(comments,'POST',{body:'Perfect',parent_id:root.id,attachment_ids:[note.id]},201)
  await page.getByText('Perfect',{exact:true}).waitFor()
  await link('precision.txt').waitFor()
  const amended = await asAgent(comments + '/' + reply.id,'PATCH',{body:'Done',version:reply.version})
  assert.equal(amended.attachments.length,1)
  await send('DELETE','/' + comments + '/' + reply.id,{version:amended.version})
  await link('precision.txt').waitFor({ state:'hidden' })
  await button('Reply').click()
  await field('Your reply').fill('Got it')
  await button('Post reply').click()
  await page.getByText('Got it',{exact:true}).waitFor()
  await page.setViewportSize({width:375,height:800})
  await mobile()
  await link('Meetings').click()
  await tab('Calendar').click()
  await button('Previous month').waitFor()
  await mobile()
  await tab('List').click()
  await field('Search meetings').fill('proposal')
  await page.getByText(meeting.title,{exact:true}).waitFor()
  await mobile()
  console.log('✓ Comments, replies, mentions and mobile calendar')

  await page.setViewportSize({width:1280,height:800})
  await button('Global search').click()
  await field('Search everywhere').fill('secondary')
  await page.getByRole('dialog').getByRole('link',{name:/Camille Test/}).click()
  await page.waitForURL('**/contacts/' + person.id)
  await link('New meeting').click()
  await page.getByRole('dialog').getByText(person.name,{exact:true}).waitFor()
  await page.getByPlaceholder('Meeting title').fill('Quick check-in')
  await button('Create meeting').click()
  await page.getByRole('heading',{name:'Quick check-in'}).waitFor()
  assert.equal(await tab('Transcript').count(),0)
  assert.equal(await page.locator('audio,video').count(),0)
  assert.equal(await page.getByText('Internal comments').count(),0)
  await button('Edit').click()
  await button('Transcript').click()
  await field('Transcript').fill('Camille: See you soon.')
  await button('Save').click()
  await page.getByText(/See you soon/).waitFor()
  assert.equal(await tab('Meeting notes').count(),0)
  await visit(new URL(page.url()).pathname + '?view=notes')
  await page.getByText(/See you soon/).waitFor()
  await button('Meeting actions').click()
  await page.getByRole('menuitem',{name:'Delete…'}).click()
  await button('Delete').click()
  await page.waitForURL('**/meetings')
  const internal = await asAgent('meetings','POST',{title:'Internal meeting',participant_ids:[me.member.id]},201)
  assert.equal(internal.organizations.length,0)
  await visit('/meetings/' + internal.id)
  await button('Edit').click()
  await field('Meeting notes').fill('Keep this note')
  await asAgent('meetings/' + internal.id,'PATCH',{version:internal.version,title:'Rescheduled meeting'})
  await button('Save').click()
  await page.getByText('The meeting has changed. Your draft is still available.').waitFor()
  assert.equal(await field('Meeting notes').inputValue(),'Keep this note')
  await button('Cancel').click()
  await page.getByRole('heading',{name:'Rescheduled meeting'}).waitFor()
  await visit('/members/' + me.member.id)
  await related.getByText('Rescheduled meeting').waitFor()
  await link('View all meetings').click()
  await page.waitForURL('**/meetings?participant_id=' + me.member.id)
  await page.getByText('Rescheduled meeting',{exact:true}).waitFor()
  await link('Clients').click()
  const supplier = await asAgent('organizations','POST',{ name:'Green House' },201)
  await button('New client').click()
  await button('From directory').click()
  await field('Select an organization').click()
  await page.getByRole('option',{ name:supplier.name }).click()
  await button('Add to clients').click()
  await link(supplier.name).waitFor()
  assert.equal((await asAgent('clients/' + supplier.id)).id,supplier.id)
  for (let day = 1; day <= 6; day++) {
    await asAgent('meetings','POST',{
      title:'Check-in ' + day, occurred_on:'2027-02-0' + day, organization_ids:[supplier.id],
    },201)
  }
  await link(supplier.name).click()
  await related.getByText('Check-in 6').waitFor()
  assert.deepEqual(await related.locator('a div span:first-child').allTextContents(),['Check-in 6','Check-in 5','Check-in 4','Check-in 3','Check-in 2'])
  await link('View all meetings').click()
  await page.getByText('Check-in 1',{exact:true}).waitFor()
  await send('DELETE','/' + path,{version:meeting.version})
  await api(download,{token:read,status:404})
  console.log('✓ Global search, prefilled creation, editing, previous links and deletion')
}
