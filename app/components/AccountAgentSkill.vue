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
  '  if (hash.digest("hex") !== process.argv[2]) throw new Error("Ce ZIP ne correspond pas au téléchargement Ops Desk. Téléchargez-le à nouveau.")',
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
  "      printf '%s\\n' 'Le skill est déjà configuré pour une autre adresse Ops Desk.' >&2",
  '      false',
  '    fi',
  ')'
].join('\n'))
const instructions = computed(() => [
  `Installe le skill Ops Desk sur la machine où tu t’exécutes, à partir du ZIP ${archiveName.value} que je viens de télécharger. L’adresse de ma console est ${origin}.`,
  'La commande ci-dessous installe le skill globalement et vérifie le ZIP avant de l’extraire. Si le navigateur a enregistré le ZIP ailleurs ou l’a renommé, adapte uniquement le chemin du fichier et conserve la vérification SHA-256. Si le ZIP n’est pas accessible depuis ton environnement, demande-moi de te le transmettre.',
  `Après l’installation, teste l’accès avec GET /agent. Si aucun jeton valide n’est disponible, configure OPS_DESK_TOKEN dans le gestionnaire de secrets. Mes jetons d’agent : ${tokensUrl}. Le jeton doit rester hors de la conversation.`,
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
    if (!name || !response._data) throw new Error('Archive indisponible')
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
  }, 'Téléchargement lancé')
}

async function copyInstructions() {
  await copy(() => navigator.clipboard.writeText(instructions.value), 'Instructions copiées')
}
</script>

<template>
  <section class="space-y-3">
    <h3 class="font-semibold text-highlighted">Connecter un agent</h3>
    <p class="text-sm text-muted">
      Téléchargez le ZIP, puis copiez les instructions et collez-les dans une conversation avec votre agent.
    </p>
    <div class="flex flex-wrap gap-2">
      <UButton type="button" label="Télécharger le ZIP" icon="i-lucide-download" color="neutral" variant="outline"
        :loading="downloading" @click="download" />
      <UButton type="button" label="Copier les instructions" icon="i-lucide-copy"
        :disabled="downloading" :loading="copying" @click="copyInstructions" />
    </div>
    <UAlert v-if="copyError" role="alert" title="Autorisez l’accès au presse-papiers puis réessayez." color="error" variant="subtle" />
    <UAlert v-if="downloadError" role="alert" title="Impossible de télécharger le ZIP"
      :description="downloadError" color="error" variant="subtle" />
  </section>
</template>
