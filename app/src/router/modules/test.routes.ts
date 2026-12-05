import type { RouteRecordRaw } from 'vue-router'

export const testRoutes: RouteRecordRaw[] = [
  {
    path: '/provas/lancamento',
    name: 'tests',
    component: () => import('@/views/test/TestsView.vue'),
    meta: { permission: 'tests.manage' }
  },
  {
    path: '/academico/periodos-de-prova',
    name: 'periodtests',
    component: () => import('@/views/test/PeriodtestsView.vue'),
    meta: { permission: 'periodtests.manage' }
  },
  {
    path: '/academico/tipos-de-prova',
    name: 'testtypes',
    component: () => import('@/views/test/TesttypesView.vue'),
    meta: { permission: 'testtypes.manage' }
  },
]