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
      INSERT INTO clients(name) VALUES ('Client précédemment créé');
      INSERT INTO activity(resource,record_id,version,member_id,fields)
        SELECT 'clients',c.id,1,m.id,'{name}' FROM clients c CROSS JOIN members m;
      INSERT INTO contacts(name,client_id,email) SELECT 'Lou',id,'lou@example.test' FROM clients;
      INSERT INTO tasks(title,client_id,contact_id) SELECT 'Rappeler',client_id,id FROM contacts;`)
    const old = (await db.query('SELECT id FROM clients')).rows[0].id
    await apply('003-directory')
    await apply('004-meetings')
    const migrated = await db.query(`SELECT o.id FROM organizations o JOIN clients c USING(id)
      JOIN contacts p ON p.organization_id=o.id JOIN tasks t ON t.contact_id=p.id AND t.client_id=o.id
      JOIN activity a ON a.record_id=o.id AND a.resource='organizations'
      JOIN contact_emails e ON e.contact_id=p.id AND e.email=p.email`)
    assert.deepEqual(migrated.rows,[{ id: old }])
    assert.equal((await db.query('SELECT id FROM organizations')).rowCount,1)
    console.log('✓ Migration sans doublon avec contacts, tâches et historique existants')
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
    name:'Atelier Indigo',email:'studio@example.test',secondary_emails:['equipe@example.test'],
    phone:'0123456789',secondary_phones:['0987654321'],notes:'**Priorité**',
  },201)
  assert.equal(partner.is_client,false)
  assert.equal((await asAgent('clients?q=Indigo')).total,0)
  assert.equal((await asAgent('organizations?q=0987654321&is_client=false')).total,1)
  const person = await asAgent('contacts','POST',{
    name:'Camille Test',role:'Directrice des opérations et des relations commerciales',
    organization_id:partner.id,email:'camille@example.test',secondary_emails:['deuxieme@example.test'],
  },201)
  assert.equal(person.client_id,null)
  await asAgent('contacts','POST',{ name:'Autre',email:'Deuxieme@example.test' },409)
  assert.equal((await asAgent('contacts?q=deuxieme')).items[0].id,person.id)
  await link('Contacts').click()
  await link(person.name).waitFor()
  await mobile()
  await button('Nouveau contact').click()
  const modal = page.getByRole('dialog')
  await modal.getByLabel('Nom',{exact:false}).fill('Personne sans entreprise')
  await field('E-mail').fill('libre@example.test')
  await button('Ajouter un e-mail').click()
  await field('E-mail 2').fill('testlibre@example.test')
  await button('Ajouter un téléphone').click()
  await button('Retirer Téléphone 2').click()
  await button('Créer').click()
  await link('Personne sans entreprise').waitFor()
  const independent = (await asAgent('contacts?q=testlibre')).items[0]
  assert.equal(independent.organization_id,null)
  assert.deepEqual(independent.secondary_emails,['testlibre@example.test'])
  await mobile()
  await page.setViewportSize({ width:1280,height:840 })
  await tab('Organisations').click()
  await link(partner.name).click()
  await page.locator('strong').filter({ hasText:'Priorité' }).first().waitFor()
  const first = await asAgent('meetings','POST',{
    title:'Premier rendez-vous', occurred_on:'2027-01-03', start_time:'15:45', kind:'call', contact_ids:[person.id],
  },201)
  const related = page.getByRole('list',{ name:'Derniers meetings' })
  await related.getByText(first.title).waitFor()
  await button('Ajouter aux clients').click()
  await page.waitForURL('**/clients/' + partner.id)
  assert.equal((await asAgent('clients/' + partner.id)).contact_count,1)
  assert.equal((await asAgent('contacts/' + person.id)).client_id,partner.id)
  assert.equal((await asAgent('clients/' + partner.id + '/activity')).length,2)
  assert.equal((await asAgent('organizations?q=Indigo')).total,1)
  await asAgent('organizations/' + partner.id + '/client','POST',{ version:partner.version },409)
  await asAgent('contacts/' + person.id,'PATCH',{ version:person.version,organization_id:client.id })
  const edited = await asAgent('meetings/' + first.id,'PATCH',{ version:first.version,contact_ids:[person.id],notes:'Suivi' })
  assert.equal(edited.contacts[0].organization_id,partner.id)
  assert.deepEqual(edited.organizations.map(o => o.id),[partner.id])
  assert.equal((await asAgent('meetings?client_id=' + partner.id)).total,1)
  await asAgent('meetings/' + first.id,'PATCH',{ version:first.version,notes:'Trop tard' },409)
  await asAgent('meetings/' + first.id,'PATCH',{ version:edited.version,task_ids:[randomUUID()] },422)
  assert.equal((await asAgent('meetings/' + first.id + '/activity')).length,2)
  await asAgent('meetings/' + first.id,'PATCH',{ version:edited.version,contact_ids:[],organization_ids:[client.id] })
  await related.getByText(first.title).waitFor({ state:'hidden' })
  assert.equal((await asAgent('meetings?client_id=' + partner.id)).total,0)
  console.log('✓ Annuaire, promotion, coordonnées secondaires, historique et anciens rattachements en direct')

  const wav = silence()
  const audio = await upload('entretien.wav',wav)
  const other = await upload('autre.webm',await clip(page))
  assert.equal(other.content_type,'video/webm')
  const srt = await upload('entretien.srt','1\n00:00:00,000 --> 00:00:01,000\nCamille: Bonjour\n\n2\n00:00:01,000 --> 00:00:03,000\nAlex: Proposition unique\n')
  const download = 'v1/inline/attachments/' + audio.id
  await api(download,{ token:read,status:404 })
  const meeting = await send('POST','/meetings',{
    title:'Entretien de décembre',occurred_on:'2027-12-01',notes:'## Décision\nRelire ce contrat',
    organization_ids:[partner.id],contact_ids:[person.id],task_ids:[task.id],participant_ids:[me.member.id],
    attachment_ids:[audio.id,other.id,srt.id],
  })
  const path = 'meetings/' + meeting.id
  assert.equal(meeting.organizations.length,3)
  assert.equal((await asAgent('meetings?task_id=' + task.id)).total,1)
  assert.equal((await asAgent('meetings?participant_id=' + me.member.id)).total,1)
  assert.equal((await asAgent('meetings?q=Proposition')).items[0].id,meeting.id)
  const results = await asAgent('search?q=Proposition')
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
  await page.getByRole('heading',{ name:'Décision' }).waitFor()
  await tab('Transcription').click()
  await button('Lire à 00:01').click()
  await page.waitForFunction(() => document.querySelector('audio')?.currentTime >= 1)
  await button('Suivre la lecture').click()
  await field('Rechercher dans la transcription').fill('Proposition')
  await page.getByText('1 passage',{ exact:true }).waitFor()
  await button('Texte brut').click()
  await page.getByText(/00:00:01,000 -->/).waitFor()
  await field('Choisir un enregistrement').selectOption(other.id)
  await page.getByText(/correspond à un autre enregistrement/).waitFor()
  await page.waitForFunction(() => document.querySelector('video')?.videoWidth === 160)
  await page.locator('video').evaluate(video => video.play())
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0)
  await field('Choisir un enregistrement').selectOption(audio.id)
  console.log('✓ Pièces, plages HTTP, téléchargement, lecture audio/vidéo et repères SRT synchronisés')

  await field('Ajouter un commentaire').fill('Avis de @Camille')
  await page.getByRole('button',{name:/Camille Test.*Personne/}).click()
  await button('Commenter').click()
  await link('@Camille Test').waitFor()
  const comments = path + '/comments'
  const [root] = await asAgent(comments)
  await asAgent(comments + '/' + root.id,'DELETE',{version:root.version},403)
  const note = await upload('precision.txt','Précision')
  const reply = await asAgent(comments,'POST',{body:'Parfait',parent_id:root.id,attachment_ids:[note.id]},201)
  await page.getByText('Parfait',{exact:true}).waitFor()
  await link('precision.txt').waitFor()
  const amended = await asAgent(comments + '/' + reply.id,'PATCH',{body:'Terminé',version:reply.version})
  assert.equal(amended.attachments.length,1)
  await send('DELETE','/' + comments + '/' + reply.id,{version:amended.version})
  await link('precision.txt').waitFor({ state:'hidden' })
  await button('Répondre').click()
  await field('Votre réponse').fill('Reçu')
  await button('Publier la réponse').click()
  await page.getByText('Reçu',{exact:true}).waitFor()
  await page.setViewportSize({width:375,height:800})
  await mobile()
  await link('Meetings').click()
  await tab('Calendrier').click()
  await button('Mois précédent').waitFor()
  await mobile()
  await tab('Liste').click()
  await field('Rechercher un meeting').fill('Proposition')
  await page.getByText(meeting.title,{exact:true}).waitFor()
  await mobile()
  console.log('✓ Commentaires, réponses, mentions et calendrier mobile')

  await page.setViewportSize({width:1280,height:800})
  await button('Recherche globale').click()
  await field('Rechercher partout').fill('deuxieme')
  await page.getByRole('dialog').getByRole('link',{name:/Camille Test/}).click()
  await page.waitForURL('**/contacts/' + person.id)
  await link('Nouveau meeting').click()
  await page.getByRole('dialog').getByText(person.name,{exact:true}).waitFor()
  await page.getByPlaceholder('Objet du meeting').fill('Point rapide')
  await button('Créer le meeting').click()
  await page.getByRole('heading',{name:'Point rapide'}).waitFor()
  assert.equal(await tab('Transcription').count(),0)
  assert.equal(await page.locator('audio,video').count(),0)
  assert.equal(await page.getByText('Commentaires internes').count(),0)
  await button('Modifier').click()
  await button('Transcription').click()
  await field('Transcription').fill('Camille : À bientôt.')
  await button('Enregistrer').click()
  await page.getByText(/À bientôt/).waitFor()
  assert.equal(await tab('Compte rendu').count(),0)
  await visit(new URL(page.url()).pathname + '?vue=notes')
  await page.getByText(/À bientôt/).waitFor()
  await button('Actions du meeting').click()
  await page.getByRole('menuitem',{name:'Supprimer…'}).click()
  await button('Supprimer').click()
  await page.waitForURL('**/meetings')
  const internal = await asAgent('meetings','POST',{title:'Réunion interne',participant_ids:[me.member.id]},201)
  assert.equal(internal.organizations.length,0)
  await visit('/meetings/' + internal.id)
  await button('Modifier').click()
  await field('Compte rendu').fill('Ne pas perdre cette note')
  await asAgent('meetings/' + internal.id,'PATCH',{version:internal.version,title:'Réunion déplacée'})
  await button('Enregistrer').click()
  await page.getByText('Le meeting a changé. Votre brouillon est conservé.').waitFor()
  assert.equal(await field('Compte rendu').inputValue(),'Ne pas perdre cette note')
  await button('Annuler').click()
  await page.getByRole('heading',{name:'Réunion déplacée'}).waitFor()
  await visit('/members/' + me.member.id)
  await related.getByText('Réunion déplacée').waitFor()
  await link('Voir tous les meetings').click()
  await page.waitForURL('**/meetings?participant_id=' + me.member.id)
  await page.getByText('Réunion déplacée',{exact:true}).waitFor()
  await link('Clients').click()
  const supplier = await asAgent('organizations','POST',{ name:'Maison Verte' },201)
  await button('Nouveau client').click()
  await button('Depuis l’annuaire').click()
  await field('Choisir une organisation').click()
  await page.getByRole('option',{ name:supplier.name }).click()
  await button('Ajouter aux clients').click()
  await link(supplier.name).waitFor()
  assert.equal((await asAgent('clients/' + supplier.id)).id,supplier.id)
  for (let day = 1; day <= 6; day++) {
    await asAgent('meetings','POST',{
      title:'Point ' + day, occurred_on:'2027-02-0' + day, organization_ids:[supplier.id],
    },201)
  }
  await link(supplier.name).click()
  await related.getByText('Point 6').waitFor()
  assert.deepEqual(await related.locator('a div span:first-child').allTextContents(),['Point 6','Point 5','Point 4','Point 3','Point 2'])
  await link('Voir tous les meetings').click()
  await page.getByText('Point 1',{exact:true}).waitFor()
  await send('DELETE','/' + path,{version:meeting.version})
  await api(download,{token:read,status:404})
  console.log('✓ Recherche globale, création préremplie, modification, liens anciens et suppression')
}
