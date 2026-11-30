import { shallowReactive } from 'vue'

export const navigation = shallowReactive({
  modules: [],
  top: [],
  active: null,
  ready: false,
  error: '',
  open: null,
  search: null
})
