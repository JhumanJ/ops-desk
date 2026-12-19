import { describe, expect, it } from 'vitest'
import { maxTranscriptCues, parseTranscript } from '../app/utils/meeting-transcript'

describe('lecture des transcriptions', () => {
  it('garde le préambule et les tours de parole horodatés, y compris les reprises et les doublons', () => {
    const raw = 'Transcript du test\nDate: 15/01/2026\n\n[01:12:30] [Léa] Bonjour.\nSuite.\n[72:30] [Marc] Salut.\n[00:02] Fin.'
    expect(parseTranscript(raw)).toEqual([
      { text: 'Transcript du test\nDate: 15/01/2026' },
      { start: 4350, speaker: 'Léa', text: 'Bonjour.\nSuite.' },
      { start: 4350, speaker: 'Marc', text: 'Salut.' },
      { start: 2, text: 'Fin.' },
    ])
  })

  it('reconnaît les millisecondes, les titres et les extraits sur plusieurs lignes', () => {
    expect(parseTranscript([
      '[00:00:02.340]', 'Premier extrait.', '',
      '**[00:05] Alice**', 'Deuxième extrait.', '',
      '**Léo Martin** `00:07`', 'Troisième extrait.', '',
      '[00:10] **Élodie :** Bonjour !',
      '[00:11] [Léo Martin · à 0 s] Salut !',
      '[00:13.050] Élodie Martin', 'Bonjour à tous.',
    ].join('\n'))).toEqual([
      { start: 2.34, text: 'Premier extrait.' },
      { start: 5, speaker: 'Alice', text: 'Deuxième extrait.' },
      { start: 7, speaker: 'Léo Martin', text: 'Troisième extrait.' },
      { start: 10, speaker: 'Élodie', text: 'Bonjour !' },
      { start: 11, speaker: 'Léo Martin', text: 'Salut !' },
      { start: 13.05, speaker: 'Élodie Martin', text: 'Bonjour à tous.' },
    ])
  })

  it('comprend les séquences TXT, les plages en minutes et les tirets', () => {
    expect(parseTranscript('00:03 Intro\n00:15 Début du test\n[00:27–00:31] Speaker A\nBonjour\n00:43 — Suite\n00:50–01:00 — Fin')).toEqual([
      { start: 3, text: 'Intro' }, { start: 15, text: 'Début du test' },
      { start: 27, end: 31, speaker: 'Speaker A', text: 'Bonjour' },
      { start: 43, text: 'Suite' }, { start: 50, end: 60, text: 'Fin' },
    ])
  })

  it('sépare les intervenants sans inventer de position', () => {
    expect(parseTranscript('Speaker A: Bonjour\nSpeaker B : Bonsoir\nLéa Dupont: Mon avis\nMarc Blanc : Merci\n[Élodie] Parfait')).toEqual([
      { speaker: 'Speaker A', text: 'Bonjour' }, { speaker: 'Speaker B', text: 'Bonsoir' },
      { speaker: 'Léa Dupont', text: 'Mon avis' }, { speaker: 'Marc Blanc', text: 'Merci' },
      { speaker: 'Élodie', text: 'Parfait' },
    ])
  })

  it('ne transforme pas les heures civiles, les dates ni les repères invalides en positions', () => {
    expect(parseTranscript('Horaires Europe/Paris.\n\n[14:11:33 – 14:11:45] Speaker A: Bonjour')).toEqual([
      { text: 'Horaires Europe/Paris.' }, { speaker: 'Speaker A', text: '[14:11:33 – 14:11:45] Bonjour' },
    ])
    const raw = 'Date: le 24\nDemain à 10:30.\n14:30 Départ\n16:00 Arrivée\n[00:78] Hors plage\n[190:00:00] Trop long'
    expect(parseTranscript(raw).every(cue => cue.start === undefined && !cue.speaker)).toBe(true)
    expect(parseTranscript(raw).map(cue => cue.text).join('\n')).toBe(raw)
  })

  it('lit le SRT numéroté avec fins explicites et texte multiligne', () => {
    expect(parseTranscript('\uFEFF1\r\n00:00:00,500 --> 00:00:03,010\r\nBonjour\r\nà tous.\r\n\r\n2\r\n00:00:04,000 --> 00:00:07,001\r\nMerci')).toEqual([
      { start: 0.5, end: 3.01, text: 'Bonjour\nà tous.' }, { start: 4, end: 7.001, text: 'Merci' },
    ])
  })

  it('lit les identifiants, voix et positions WebVTT sans traiter du HTML', () => {
    expect(parseTranscript([
      'WEBVTT', '', 'tour-1', '00:00.010 --> 00:03.200 align:start position:10%',
      '<v Léa>Bonjour</v>', '', 'tour-2', '00:05.000 --> 00:06.000', '<v.test Tom>Merci <script>test</script></v>',
    ].join('\n'))).toEqual([
      { speaker: 'Léa', start: 0.01, end: 3.2, text: 'Bonjour' },
      { speaker: 'Tom', start: 5, end: 6, text: 'Merci <script>test</script>' },
    ])
  })

  it('conserve le texte libre, y compris si le nombre de segments dépasserait la limite', () => {
    expect(parseTranscript('  \r\n')).toEqual([])
    expect(parseTranscript('Un seul\nparagraphe libre.')).toEqual([{ text: 'Un seul\nparagraphe libre.' }])
    const raw = '[00:03] Bonjour\n'.repeat(maxTranscriptCues + 1)
    expect(parseTranscript(raw)).toEqual([{ text: raw }])
  })
})
