import { shallowReactive } from 'vue'

export const navigation = shallowReactive({
  primary: [],
  secondary: [],
  configurable: [],
  top: [],
  mobileSecondaryOpen: false,
  active: null,
  ready: false,
  error: '',
  open: null,
  search: null,
  setPinned: null,
  moveModule: null,
  resetLayout: null,
  updatesEnabled: false,
  setUpdatesEnabled: null
})
