import { shallowReactive } from 'vue'

export const navigation = shallowReactive({
  primary: [],
  secondary: [],
  configurable: [],
  top: [],
  mobileSecondaryOpen: false,
  setDesktopMenu: null,
  active: null,
  home: null,
  ready: false,
  error: '',
  open: null,
  openEntryShortcut: null,
  search: null,
  setPinned: null,
  moveModule: null,
  getEntryShortcutSource: null,
  addEntryShortcut: null,
  moveEntryShortcut: null,
  removeEntryShortcut: null,
  resetLayout: null,
  updatesEnabled: false,
  setUpdatesEnabled: null
})
