import { shallowReactive } from 'vue'

export const entryOpenModes = {
  never: 'settings.entryTabs.never',
  'cross-module': 'settings.entryTabs.crossModule',
  always: 'settings.entryTabs.always'
}
export const defaultEntryMode = 'cross-module'

export const navigation = shallowReactive({
  primary: [],
  categories: [],
  expandedCategory: '',
  expandCategory: null,
  configurable: [],
  top: [],
  bottom: [],
  mobileMenuOpen: false,
  settingsOpen: false,
  announcementOpen: false,
  openSettings: null,
  closeSettings: null,
  openAnnouncement: null,
  closeAnnouncement: null,
  active: null,
  home: null,
  homeActions: null,
  showHomeMascot: true,
  visitorAnalytics: false,
  analyticsLocked: false,
  entryOpenMode: defaultEntryMode,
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
