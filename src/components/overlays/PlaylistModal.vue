<script setup>
import { reactive, ref, watch } from 'vue'
import { Globe, Lock, Users, X } from 'lucide-vue-next'
import AuraButton from '@/components/ui/AuraButton.vue'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  playlist: {
    type: Object,
    default: null,
  },
  saving: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close', 'submit'])

const errorText = ref('')
const form = reactive({
  name: '',
  description: '',
  visibility: 'public',
  collaborative: false,
})

watch(
  () => [props.open, props.playlist],
  ([isOpen]) => {
    if (!isOpen) return
    errorText.value = ''
    if (props.playlist) {
      form.name = props.playlist.name || ''
      form.description = props.playlist.description || ''
      form.visibility = props.playlist.visibility || 'public'
      form.collaborative = Boolean(props.playlist.collaborative)
    } else {
      form.name = ''
      form.description = ''
      form.visibility = 'public'
      form.collaborative = false
    }
  },
  { immediate: true },
)

function handleSubmit() {
  const trimmedName = form.name.trim()
  if (!trimmedName) {
    errorText.value = 'Playlist name is required.'
    return
  }
  errorText.value = ''
  emit('submit', {
    name: trimmedName,
    description: form.description.trim(),
    visibility: form.visibility,
    collaborative: form.collaborative,
  })
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4 backdrop-blur-xs"
        @click.self="emit('close')"
      >
        <div class="w-full max-w-[460px] rounded-[28px] border border-stone bg-surface p-7 text-ink shadow-[0_30px_70px_-18px_rgba(11,45,40,0.42)]">
          <div class="flex items-center justify-between">
            <div>
              <p class="aura-eyebrow text-taupe">
                {{ playlist ? 'Edit Details' : 'New Collection' }}
              </p>
              <h2 class="mt-1 text-[22px] font-bold tracking-tight text-ink">
                {{ playlist ? 'Edit Playlist' : 'Create Playlist' }}
              </h2>
            </div>

            <button
              type="button"
              class="flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-parchment hover:text-ink cursor-pointer"
              aria-label="Close modal"
              @click="emit('close')"
            >
              <X class="h-4.5 w-4.5" />
            </button>
          </div>

          <form class="mt-5 space-y-4" @submit.prevent="handleSubmit">
            <div>
              <label for="playlist-name" class="block text-[12.5px] font-semibold text-ink">
                Name
              </label>
              <input
                id="playlist-name"
                v-model="form.name"
                type="text"
                maxlength="100"
                placeholder="Late Night Studio Mix"
                class="mt-1.5 h-11 w-full rounded-[14px] border border-stone bg-surface px-3.5 text-[14px] text-ink focus:border-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-800/10"
              >
              <p v-if="errorText" class="mt-1.5 text-[12px] font-medium text-coral-hover">
                {{ errorText }}
              </p>
            </div>

            <div>
              <label for="playlist-desc" class="block text-[12.5px] font-semibold text-ink">
                Description <span class="font-normal text-ink-muted">(optional)</span>
              </label>
              <textarea
                id="playlist-desc"
                v-model="form.description"
                rows="3"
                maxlength="500"
                placeholder="Add notes about the mood or sequence..."
                class="mt-1.5 w-full resize-none rounded-[14px] border border-stone bg-surface px-3.5 py-2.5 text-[13.5px] text-ink focus:border-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-800/10"
              />
            </div>

            <div>
              <span class="block text-[12.5px] font-semibold text-ink">Visibility</span>
              <div class="mt-1.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  class="flex h-10 items-center justify-center gap-2 rounded-xl border text-[13px] font-semibold transition-colors cursor-pointer"
                  :class="
                    form.visibility === 'public'
                      ? 'border-emerald-900 bg-emerald-900 text-ivory'
                      : 'border-stone bg-parchment/55 text-ink-muted hover:text-ink'
                  "
                  @click="form.visibility = 'public'"
                >
                  <Globe class="h-4 w-4" />
                  <span>Public</span>
                </button>
                <button
                  type="button"
                  class="flex h-10 items-center justify-center gap-2 rounded-xl border text-[13px] font-semibold transition-colors cursor-pointer"
                  :class="
                    form.visibility === 'private'
                      ? 'border-emerald-900 bg-emerald-900 text-ivory'
                      : 'border-stone bg-parchment/55 text-ink-muted hover:text-ink'
                  "
                  @click="form.visibility = 'private'"
                >
                  <Lock class="h-4 w-4" />
                  <span>Private</span>
                </button>
              </div>
            </div>

            <div class="flex items-center justify-between rounded-2xl border border-stone bg-parchment/55 px-4 py-3">
              <div class="flex items-center gap-2.5">
                <Users class="h-4 w-4 text-emerald-800" />
                <div>
                  <p class="text-[13px] font-semibold text-ink">Collaborative</p>
                  <p class="text-[11.5px] text-ink-muted">Allow invited collaborators to reorder &amp; edit tracks</p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                :aria-checked="form.collaborative"
                class="relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer"
                :class="form.collaborative ? 'bg-coral' : 'bg-stone'"
                @click="form.collaborative = !form.collaborative"
              >
                <span
                  class="block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow-xs transition-transform"
                  :class="form.collaborative ? 'translate-x-5.5' : 'translate-x-0.5'"
                />
              </button>
            </div>

            <div class="flex items-center justify-end gap-2.5 pt-2">
              <AuraButton variant="secondary" size="md" @click="emit('close')">
                Cancel
              </AuraButton>
              <AuraButton type="submit" variant="coral" size="md" :loading="saving">
                {{ playlist ? 'Save changes' : 'Create playlist' }}
              </AuraButton>
            </div>
          </form>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
