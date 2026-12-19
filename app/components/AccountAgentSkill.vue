<script setup lang="ts">
const origin = import.meta.client ? window.location.origin : ''
const tokensUrl = origin + '/agents'
const buildArchiveName = useRuntimeConfig().public.agentSkillArchiveName
const archiveName = useState('ops-agent-skill-archive-name', () => buildArchiveName)
const shellQuote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'"
const verifyArchive = [
  'import { createHash } from "node:crypto"',
  'import { createReadStream } from "node:fs"',
  'const hash = createHash("sha256")',
  'try {',
  '  for await (const chunk of createReadStream(process.argv[1])) hash.update(chunk)',
  '  if (hash.digest("hex") !== process.argv[2]) throw new Error("This ZIP does not match your Ops Desk download. Download it again.")',
  '} catch (error) {',
  '  console.error(error.message)',
  '  process.exitCode = 1',
  '}'
].join('\n')
const command = computed(() => [
  '(',
  '  desk_skill_root="$HOME/.agents/skills"',
  `  desk_skill_archive="$HOME/Downloads/"${shellQuote(archiveName.value)}`,
  '  desk_skill_config="$desk_skill_root/ops-desk/origin.txt"',
  `  desk_skill_origin=${shellQuote(origin)}`,
  '  desk_skill_snapshot="$(mktemp)" || exit 1',
  '  trap \'rm -f "$desk_skill_snapshot"\' EXIT',
  '  cp "$desk_skill_archive" "$desk_skill_snapshot" &&',
  `    node --input-type=module -e ${shellQuote(verifyArchive)} "$desk_skill_snapshot" ${shellQuote(archiveName.value.slice('ops-desk-'.length, -'.zip'.length))} &&`,
  '    mkdir -p "$desk_skill_root/ops-desk" &&',
  '    ( [ -e "$desk_skill_config" ] || (set -C; printf \'%s\\n\' "$desk_skill_origin" > "$desk_skill_config") ) &&',
  '    if [ "$(cat "$desk_skill_config")" = "$desk_skill_origin" ]; then',
  '      unzip -o "$desk_skill_snapshot" -d "$desk_skill_root"',
  '    else',
  "      printf '%s\\n' 'This skill is already configured for another Ops Desk instance.' >&2",
  '      false',
  '    fi',
  ')'
].join('\n'))
const instructions = computed(() => [
  `Install the Ops Desk skill on the machine where you run using the ${archiveName.value} ZIP I just downloaded. My workspace is at ${origin}.`,
  'The command below installs the skill globally and verifies the ZIP before extracting it. If the browser saved it under another name or in a different folder, change only the file path. Keep the SHA-256 check. If you cannot access the ZIP, ask me to share it.',
  `After installation, run GET /agent to verify access. If no valid token is available, set OPS_DESK_TOKEN in your secret manager. I can manage tokens at ${tokensUrl}. Keep the token out of the conversation.`,
  '',
  '```sh',
  command.value,
  '```'
].join('\n'))
const { busy: downloading, error: downloadError, run } = useOpsMutation({ showPendingToast: false })
const { busy: copying, error: copyError, run: copy } = useOpsMutation()

async function download() {
  await run(async () => {
    const response = await $fetch.raw<Blob>('/api/v1/agent/skill.zip', { responseType: 'blob' })
    const disposition = response.headers.get('content-disposition') ?? ''
    const name = /^attachment; filename="(ops-desk-[a-f0-9]{64}\.zip)"$/i.exec(disposition)?.[1]
    if (!name || !response._data) throw new Error('Archive unavailable')
    const url = URL.createObjectURL(response._data)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    try {
      link.click()
      archiveName.value = name
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
  }, 'Download started')
}

async function copyInstructions() {
  await copy(() => navigator.clipboard.writeText(instructions.value), 'Instructions copied')
}
</script>

<template>
  <section class="space-y-3">
    <h3 class="font-semibold text-highlighted">Connect an agent</h3>
    <p class="text-sm text-muted">
      Download the ZIP, then copy the instructions and paste them into a chat with your agent.
    </p>
    <div class="flex flex-wrap gap-2">
      <UButton type="button" label="Download ZIP" icon="i-lucide-download" color="neutral" variant="outline"
        :loading="downloading" @click="download" />
      <UButton type="button" label="Copy instructions" icon="i-lucide-copy"
        :disabled="downloading" :loading="copying" @click="copyInstructions" />
    </div>
    <UAlert v-if="copyError" role="alert" title="Allow clipboard access and try again." color="error" variant="subtle" />
    <UAlert v-if="downloadError" role="alert" title="Could not download the ZIP"
      :description="downloadError" color="error" variant="subtle" />
  </section>
</template>
