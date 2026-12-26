import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useLoadingStore } from '@/stores/loading'
import { useToastStore } from '@/stores/toast'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/auth',
      name: 'auth',
      component: () => import('@/views/AuthView.vue'),
      meta: { guestOnly: true, shellKey: 'auth', title: 'Sign in — Aura' },
    },
    {
      path: '/',
      component: () => import('@/components/layout/AppShell.vue'),
      meta: { requiresAuth: true, shellKey: 'app' },
      children: [
        {
          path: '',
          name: 'home',
          component: () => import('@/views/HomeView.vue'),
          meta: { title: 'Home — Aura' },
        },
        {
          path: 'explore',
          name: 'explore',
          component: () => import('@/views/ExploreView.vue'),
          meta: { title: 'Explore — Aura' },
        },
        {
          path: 'search',
          name: 'search',
          component: () => import('@/views/SearchView.vue'),
          meta: { title: 'Search — Aura' },
        },
        {
          path: 'album/:albumId',
          name: 'album',
          component: () => import('@/views/AlbumView.vue'),
          meta: { title: 'Album — Aura' },
        },
        {
          path: 'artist/:slug',
          name: 'artist',
          component: () => import('@/views/ArtistView.vue'),
          meta: { title: 'Artist — Aura' },
        },
        {
          path: 'library',
          name: 'library',
          component: () => import('@/views/LibraryView.vue'),
          meta: { title: 'Library — Aura' },
        },
        {
          path: 'liked',
          name: 'liked',
          component: () => import('@/views/LikedSongsView.vue'),
          meta: { title: 'Liked Songs — Aura' },
        },
        {
          path: 'playlist/:playlistId',
          name: 'playlist',
          component: () => import('@/views/PlaylistView.vue'),
          meta: { title: 'Playlist — Aura' },
        },
        {
          path: 'user/:username',
          name: 'profile',
          component: () => import('@/views/ProfileView.vue'),
          meta: { title: 'Profile — Aura' },
        },
        {
          path: 'settings',
          name: 'settings',
          component: () => import('@/views/SettingsView.vue'),
          meta: { title: 'Settings — Aura' },
        },
        {
          path: 'studio',
          name: 'studio',
          component: () => import('@/views/StudioView.vue'),
          meta: { title: 'Creator Studio — Aura', requiresRoles: ['admin', 'uploader'] },
        },
        {
          path: 'admin',
          name: 'admin',
          component: () => import('@/views/AdminView.vue'),
          meta: { title: 'Admin Console — Aura', requiresRoles: ['admin'] },
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: { name: 'home' },
    },
  ],
})

router.beforeEach(async to => {
  const loading = useLoadingStore()
  const auth = useAuthStore()

  loading.startRoute()

  if (!auth.initialized) {
    await auth.bootstrap()
  }

  if (to.meta?.requiresAuth && !auth.isAuthenticated) {
    return {
      name: 'auth',
      query: to.fullPath && to.fullPath !== '/' ? { redirect: to.fullPath } : undefined,
    }
  }

  if (to.meta?.guestOnly && auth.isAuthenticated) {
    const redirect = typeof to.query.redirect === 'string' && to.query.redirect.startsWith('/')
      ? to.query.redirect
      : '/'
    return redirect
  }

  const requiredRoles = to.meta?.requiresRoles
  if (Array.isArray(requiredRoles) && requiredRoles.length > 0) {
    if (!requiredRoles.includes(auth.user?.role)) {
      const toast = useToastStore()
      toast.warning("You don't have permission to access that area.")
      return { name: 'home' }
    }
  }

  return true
})

router.afterEach(to => {
  const loading = useLoadingStore()
  loading.finishRoute()
  if (to.meta?.title) {
    document.title = String(to.meta.title)
  }
})

router.onError(() => {
  const loading = useLoadingStore()
  loading.finishRoute()
})

export default router
