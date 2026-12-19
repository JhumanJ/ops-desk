import { stopLiveEvents } from '../utils/live-events'

export default defineNitroPlugin(nitro => {
  nitro.hooks.hook('close', stopLiveEvents)
})
