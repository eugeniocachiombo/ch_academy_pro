import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth.store'
import UnauthorizedView from '@/views/UnauthorizedView.vue'
import BlockedView from '@/views/BlockedView.vue'
import { isRouteLoading } from '@/composables/useRouteLoading'

// Importação das rotas modularizadas
import { academicRoutes } from './modules/academic.routes'
import { financialRoutes } from './modules/financial.routes'
import { studentsRoutes } from './modules/students.routes'
import { teachersRoutes } from './modules/teachers.routes'
import { communicationsRoutes } from './modules/communications.routes'
import { reportsRoutes } from './modules/reports.routes'
import { settingsRoutes } from './modules/settings.routes'
import { institutionsRoutes } from './modules/institutions.routes'
import { rhRoutes } from './modules/rh.routes'
import { testRoutes } from './modules/test.routes'

declare module 'vue-router' {
  interface RouteMeta {
    /** Rotas públicas não exigem sessão e não mostram sidebar/cabeçalho. */
    public?: boolean
    /** Permissão necessária para acessar a rota (ex: 'academic_year.manage') */
    permition?: string
  }
}

const routes: RouteRecordRaw[] = [
  { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { public: true } },
  { path: '/', name: 'dashboard', component: () => import('@/views/DashboardView.vue') },
  { path: '/documentacao', name: 'doc', component: () => import('@/views/Documentation.vue') },
  { path: '/acesso-negado', name: 'unauthorized', component: UnauthorizedView, meta: { public: true } },
  { path: '/conta-bloqueada', name: 'blocked', component: BlockedView, meta: { public: true } },

  // Agrupando todas as rotas dos módulos via spread operator (...)
  ...academicRoutes,
  ...financialRoutes,
  ...studentsRoutes,
  ...teachersRoutes,
  ...communicationsRoutes,
  ...reportsRoutes,
  ...settingsRoutes,
  ...institutionsRoutes,
  ...rhRoutes,
  ...testRoutes,
  { path: '/:pathMatch(.*)*', redirect: { name: 'dashboard' } },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

let loadingTimeout: ReturnType<typeof setTimeout> | undefined

router.beforeEach(async (to, from) => {
  if (to.fullPath !== from.fullPath) {
    clearTimeout(loadingTimeout)
    isRouteLoading.value = true
  }

  const authStore = useAuthStore()

  // 1. Autenticação (a store já faz initUser() ao ser criada)
  if (!to.meta.public && !authStore.isAuthenticated) {
    return { name: 'login', query: to.fullPath !== '/' ? { redirect: to.fullPath } : undefined }
  }

  // 2. Já autenticado tentando acessar o login
  if (to.name === 'login' && authStore.isAuthenticated) {
    return { name: 'dashboard' }
  }

  // 3. Rotas protegidas: espera roles/permissões e valida a permissão da rota
  if (!to.meta.public) {
    try {
      await authStore.loadAccess()
    } catch {
      return { name: 'login' }
    }

    // Se o utilizador estiver bloqueado, redireciona para a página de bloqueio
    if (authStore.currentUser?.status === 'BLOCKED' && to.name !== 'blocked') {
      return { name: 'blocked' }
    }

    if (to.meta.permition && !authStore.getPermition(to.meta.permition)) {
      return { name: 'unauthorized' }
    }
  }
})

router.afterEach(() => {
  clearTimeout(loadingTimeout)
  loadingTimeout = setTimeout(() => {
    isRouteLoading.value = false
  }, 200)
})

router.onError(() => {
  clearTimeout(loadingTimeout)
  isRouteLoading.value = false
})

export default router