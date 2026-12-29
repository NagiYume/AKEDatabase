# Special announcement

AKEData 1.5 is here! Explore the redesigned home page in our biggest feature update since launch.

Tell us about any issues in our [feedback survey](https://v.wjx.cn/vm/tU0gAXM.aspx#).

# AKEData Version Changelog

### v1.5.5

- Choose how entries open in Global settings. By default, links open a new tab only when you switch modules. You can also choose to stay in the current tab or always open a new one. Desktop and mobile preferences are saved separately.
- Alongside “Preload favorites”, you can now choose “Preload all data” to load pages, game tables, and shared indexes for all available modules. This can use significant bandwidth and memory. Images, Json, and Prefab assets are excluded.
- Missions now appears first under Missions & Archives. Gameplay & Missions is now called Gameplay & Events. Switching story scenes keeps you on the page, and the last scene you select stays open even if an earlier request finishes later.
- After following a direct link to an entry, you can return to the module overview without reloading the page. Missions, Shop, Regions, and other pages now load independent data in parallel.
- Preview weapons keep their attributes in the details and filters even when the game’s Essence table lacks a matching entry. Candle Light’s third attribute is now available in the filter. Its Chinese attribute and skill name temporarily read “不息”.
- Skill and Buff lists, details, and related links show full IDs again, making it easier to trace skills and status effects.

### v1.5.4

- Sitewide search now uses AKEData’s own index. Your browser matches keywords locally, so queries are no longer sent to a third-party search service. The first search loads the index and game text. Later searches on the same page reuse that data.
- Search uses your selected language and falls back to Simplified Chinese for untranslated text. Enter a line of dialogue or a mission objective and select a linked result to open the entry. Matches without a confirmed link still appear under “Unconfirmed module”.
- The search index tracks the latest game data. When you select an older version, you can still search its text, but some results may lack a direct link to the original entry.

### v1.5.3

- Missions is now visible by default at the top of Gameplay & Missions. Your pins and custom order are preserved. Sitewide search can open a mission from its name, objective text, or a linked line of dialogue.
- Story order covers 251 mission segments across 94 video parts. Open the Dialogue timeline to search by keyword or timestamp, step through matches, and select a timestamp to jump to the original video. Continue conversations across parts. Times refer to the recording, and scenes with an uncertain mission step are marked.
- Play individual lines of dialogue, radio transmissions, calls, and voice messages. The language setting is shared with operator voices and supports Chinese, Japanese, English, and Korean. When both recordings are available, the male Endministrator is selected by default. Switching versions also updates the corresponding lines and portrait.
- In All missions, filter by chapter or type to see how to start a mission, its prerequisites, branches, objectives, and rewards. Expand or collapse all steps, jump to a specific step, or try different replies in supported chats.
- Open Combat under Combat & Challenges or select “View combat mechanics” on an operator’s page. Explore combo skill triggers and skill interactions, compare levels, and adjust inputs to estimate effects. Follow links to Skill and Buff to trace actions and status effects. Estimates use game data and may differ from damage in battle.
- Select a banner in the Headhunting calendar to see its full operator lineup and the linked Arsenal lineup. Open “Guarantees and rewards” to see milestones by pull or issue count and learn how Urgent Recruitment, dossiers, and reruns work.
- Gilberta has new expressions on the home page. She turns to follow the pointer while hovering and nods off when idle. Turn off “Show homepage mascot” in Global settings to hide her. More languages now have translations for settings, module names, and enemy attributes.

### v1.5.2

- The About page now has a Development timeline. It opens at the latest release. Scroll, drag sideways, or use the arrow keys to explore past updates. Select “Latest” to return to the end.
- Select a month below the timeline to jump to its first entry. The first month with entries each year shows the year instead. Select it to jump to that year’s first entry. Scroll horizontally to see more months.
- Gilberta walks along the right edge of the timeline as you scroll. Cards unfold behind her, alternating above and below the line, and fold away when you reverse direction.
- Gilberta peeks out from behind the new AKEData wordmark on the home page. Click her to see different expressions, or drag her out to watch her hover on her staff. Click her again or drag her back to the wordmark to send her home.
- The home page interactions are available on wide screens with a mouse or another fine pointer. Narrow screens show a still image of Gilberta. With reduced motion enabled, Gilberta stays still on the home page and timeline jumps are instant.

### v1.5.1

- Card Games is now visible by default under Gameplay & Missions. The overview and directory group resources by mode. Open Blackjack or Landlord to see schedules, player counts, and step-by-step tutorials.
- The Relic gallery shows all relics and their effects on one page. Search by name or effect and filter by slots used. Find enhancements under Card changes. The directory no longer lists each relic and enhancement separately, but sitewide search still opens individual entries.
- In Round settlement, select a rank to highlight its column and compare gold gained and HP lost across rounds.
- See all 54 cards, including both jokers, in “Card faces and suits”. Cards have a white background with the rank and suit in the upper left. In “Hands and examples”, hands are grouped by type. Cards overlap within each group, and a plus sign separates the main hand from its kickers. Clicking images in Card Games no longer enlarges them.
- The Event Timeline in Event Overview now covers limited-time events since launch. Scroll or drag sideways to browse, select an event for details, or choose “Back to today” to return to the current date. Names and artwork for long events stay in view as you scroll.
- The Event Timeline and Headhunting calendar now respond immediately when you reverse the scroll direction. Dragging is also less likely to trigger an accidental click on an event or banner.
- Updated the sponsor list on the About page.

### v1.5.0

- The home page now shows featured operators alongside ongoing and upcoming events. Hover over a card or focus it with the keyboard to switch from the countdown to start and end times in Beijing time (UTC+8). Select a card to open the banner or event.
- Recent updates lists operators, weapons, equipment, and events added since the baseline version. Operators and weapons have separate labels for previews and releases. Use Continue browsing to reopen an entry, or expand History to view or clear your list.
- Select the data status on the home page to see the data version and when it was updated. With Latest selected, the home page checks for updates every minute and reloads when new data is available. If you select a historical version, the site stays on that version.
- Headhunting has moved out of Events and into Gameplay & Missions. Browse the calendar by date or banner number and drag the timeline sideways to revisit past banners. Select a banner to highlight its operator and signature weapon, or search by operator, weapon, or banner name.
- The calendar shows when each operator debuted, whether they were available off-rate in the next two chartered banners, and how many days have passed since their last rate-up. Select a Weapon Claim name to open the corresponding Shop item, then select “View banner” to return. Dates are estimates based on game data. Pinning an Arsenal banner only changes its position in recommendations. Check in-game for exact dates.
- Turn on “Show hidden modules” in Global settings, then open Gameplay & Missions → Card Games. The new Card game overview lists schedules, player counts, and tutorial links. Browse the Relic gallery, view illustrated effects, or select a sample hand to enlarge it.
- The standalone Version changes page has been removed. Go to Global settings → Game data and turn on “Show changes between data versions” to compare values and text within entries. The default baseline is the last available hotfix of the previous major game version. You can also choose an earlier version manually. Turn on “Show hidden modules” as well to access “Show configuration file changes”.
- The new light theme uses warm grays and orange-red accents across the home page and all modules. To keep the blue-gray palette, choose Global settings → Theme → Light (Classic).
- On desktop, click the right edge of the main menu or page directory to collapse it. Click again to restore its previous width, drag to resize, or double-click to reset the width. Ctrl+K (⌘K on Mac) focuses the home page search box or opens sitewide search on other pages.
- Desktop and mobile now remember “Open entries in a new tab” separately. New visitors open entries in the current tab by default. Existing desktop preferences carry over. Use the middle mouse button or the context menu to open an individual link in a new tab.
- On wide desktop screens, drag and fling the letters in the AKEData logo on the home page. Double-click the logo or press Esc to bring them back. This animation is disabled when your system requests reduced motion.
- Fixed an issue that stopped the page from scrolling when the pointer was over a short list. Changing an archive filter now keeps keyboard focus on the selected button.
- Fixed repeated downloads after using “Force-refresh web cache”. Refreshing preserves your settings and browsing history. Fixed incorrect emoji in Baker reactions and dialogue choices.

### v1.4.8

- Version comparison has been redesigned. Go to Global settings → Game data and turn on “Show changes between data versions”. Choose Latest or a specific data version, then select an earlier hotfix as the baseline.
- See changes directly in each entry. Old values appear in red with a strikethrough, and new values are highlighted in green. If only a few characters changed, only those characters are marked. The Data changes bar stays in view as you scroll. Select “Next change” to jump to the next edit, or switch either version in the bar to update your global settings.
- Open Resources & Tools → Version changes and select “Compare” to review changes across 19 modules, including Operators, Weapons, Items, Industrial Facilities, Weekly Tasks, and Protocol Pass Tasks. Search by name, filter by module or change type, and open any entry still available in the selected version. Loading both versions for the first comparison may use significant bandwidth.
- Entries with additions appear first, followed by entries with edits only. For example, a medal category gets both badges if it gains a new medal and an existing medal’s requirements change. New enemy variants are highlighted as entire cards.
- By default, comparisons cover content shown on the page. To inspect the underlying configuration, turn on “Show hidden modules” and then “Show configuration file changes”. Configuration changes appear at the bottom of the entry.
- Fixed incorrect discounted prices and aligned price calculations across the Shop, Contingency Contract shop, and Yuanyuan Villa. Fixed overlapping facility descriptions and level rewards in Regional Development and a missing label in Protocol Pass Tasks.
- Updated the watermarks on pages and exported images to suit each theme.

### v1.4.7

- Favorites now appears at the top of the sidebar and the mobile module menu. It starts with Operators, Weapons, Equipment, Items, Enemies, and Events. Browse the remaining modules in six collapsible categories. Opening a module expands its category automatically. Added icons for 19 modules.
- On desktop, use the pin beside a module to add it to or remove it from Favorites. Drag favorites to reorder them. On mobile, favorites appear in three columns. On either device, go to Global settings → Module navigation to manage favorites or restore the default layout. Your pin preferences, custom order, and entry shortcuts carry over.
- Type a module or category name in the navigation search box to see matching modules. On desktop, press Ctrl+K (⌘K on Mac) to focus the box. Use the arrow keys to select a module and press Enter to open it. Pressing Enter directly in the search box still searches the entire site.
- Each category shows how many modules have updates. Updates no longer change your Favorites list. Preload favorites loads the pages and data tables for your favorite modules and the modules linked by your shortcuts.
- Advanced search in Assets lets you combine multiple filename conditions with path and extension filters. Results update as you type, and you can page through all matches.
- Download a folder and its subfolders or all search results as a ZIP file. Review the file count and estimated size before downloading, and cancel at any time. Each download is limited to 1,000 files and 500 MB in total.

### v1.4.6

- Updated the site logo in the browser tab, sidebar, and About page, and refined dragging and loading backgrounds on the home page. The mobile home page, bottom bar, module directories, cards, tables, and drawers now fit narrow screens more comfortably. Operator, weapon, and enemy pages share an artwork viewer with full-screen support.
- Industrial Facilities is now in the main menu, with facility specs, operating modes, recipes, fuels, and batteries. Item pages and site search link to related equipment and facilities. Item pages also link directly to matching weapons, fuels, and batteries. The enemy directory adds faction and rarity filters, and some entry tags act as filter shortcuts.
- Dungeons, Umbral Monument, Echoes of War, and Contingency Contract use stage scripts to identify enemy spawns. Contingency Contract updates its enemy list as you select risks and marks spawns with uncertain sources or triggers.
- Mission details show how prerequisite steps branch and rejoin, with stage descriptions, objectives, and story dialogue restored. Lists, details, and search summaries use the same renderer for in-game text styles, icons, and glossary links.
- Global Settings can preload the modules in your current main menu and their required TableCfg data. The asset browser and site search reuse indexes and shared requests, and some modules load known resources directly.
- Research adds a Chinese article on the official Endfield launcher APIs, available when hidden modules are enabled. The data access guide adds instructions for resizing large images.
- The repository adds AKE Stream Tool for on-demand downloads and incremental exports of Windows TableCfg and images across game versions. AKE Data Tool reuses more extraction results, and AKE Server Tool can reuse tables already published with identical content.

### v1.4.5

- First- and second-level module lists support custom ordering and drag-and-drop. Add item shortcuts to the first-level menu, with navigation positions and read states saved separately in the browser.
- Site search places module filters and pagination next to the search box, supports expandable results, and restores filters, page, expanded items, and scroll position when returning. The asset browser builds indexes in batches, paginates results, loads thumbnails on demand, and previews images and JSON in a separate panel.
- Research, Industrial Tech Tree, Weapon Exchange, Spaceship, and Inn pages share more consistent layouts and interactions. Research articles support section highlights, deep links, and image previews. Tech-tree plans retain their viewing position and support consecutive search-result navigation.
- Energy Alluvium supports combined filters for base stats, bonus stats, and skills, and links Crafting Manual materials to enemies that drop them. The two character generators share character selection, skill cards, search, options, and export controls.
- Enabling hidden modules no longer opens a confirmation dialog. The About page has an updated sponsorship list.

### v1.4.4

- Added Energy Alluvium. The overview compares 14 Severe Energy Alluvia and 31 Essence traits, with checkmarks and crosses showing which traits each location can roll. Trait headings turn vertical when the horizontal headings run out of space.
- Select a World Level to see the recommended level, stamina cost, first-clear rewards, clear rewards, and possible Essence drops. Select an enemy wave to see its positions on the spawn map. Enemy cards show levels and combat stats.
- The Crafting Manual Farming Guide lists one row per location, with separate columns for enemies across World Levels and the Crafting Manual materials available there. It covers 37 materials.
- Enemy pages link to their drops, and item pages list the enemies that drop them under How to Obtain. Energy Alluvium source tags and relevant site search results link directly to the corresponding location.
- The Research section has an updated Chinese guide to entity attributes, damage types, and in-game damage multipliers.
- The About page adds `contact@akedata.wiki` and shows the full updated sponsor list in every site language. Interface entries missing a translation now fall back to Chinese, with existing translations preserved.
- The event timeline uses events with a defined end time to set its display range. It includes permanent events whose start date falls within that range.

### v1.4.3

- Open the recipe tree on an item page and switch to another item's production chain without leaving the page or losing your zoom and viewing position. The standalone viewer in Miscellaneous also lets you search for an item.
- When an item has several recipes, expand the alternatives and choose a default for that item. Your browser remembers the choice. You can pan, zoom, enter full screen, or export the expanded tree as a PNG.
- Item pages list recipes that produce the selected item and recipes that consume it. Each card highlights the selected item. Item and equipment recipe cards show input and output quantities, along with the facility and crafting time when available.
- Item filters, sidebar labels, and overview groups now use the game's base item types. For example, Ferrium appears under Material, and its item page also shows the Products label.

### v1.4.2

- The full Arsenal Exchange calendar is back in its 12-column layout. Weeks run Thursday to Wednesday, starting January 22, 2026. Each row shows the six-star and five-star weekly weapons alongside seven days of the repeating 21-day rotation. Hover over a weapon icon to see its name and exact sale period.
- Limited-time packs such as the Echoes of Protocol Collection Pack now show their purchase periods. The shop, recommendations, and site search hide a pack at the closing time in its own China server schedule, when one is available. Enable **Show hidden modules** in Global Settings to look up expired packs.
- Despot Weaponized in Umbral Monument groups stages and tasks by half. Triaggelos unlocks on December 2 at 12:00, and Nefarith unlocks on December 9 at 04:00. The limited-time rewards for Monumental Revelation: Tyranny end on December 23 at 04:00.
- Event details now show stage unlocks, milestones, calendar listings, and featured periods. Contingency Contract lists the challenge deadline and event end separately, and Echoes of War shows the weekly rotations. Dungeons, regions, missions, card games, and the inn also show their availability.
- Operator, weapon, equipment, item, medal, and business card pages now show the relevant trial, exchange, or display periods. Site search links stage names, tasks, and event notices to their pages.
- Developers can look up the TableCfg file list, file sizes, and MD5 checksums for each published game data version in the asset index. The site's crawler instructions link to the data guide, and the About page has an updated sponsor list. [Data access guide](https://github.com/NagiYume/AKEDatabase/blob/main/DATA_API.md)

### v1.4.1

- Model Preview is now the first entry in Misc, followed by Business Card Preview. Select **View Preview** at the bottom of a business card theme's item page to open that theme.
- Business card previews use the game's Prefab data and support expanded, compact, side-by-side, and enlarged views. Avatars, frames, operators, medals, and text are editable, and drafts are saved in your browser. This update fixes the decorative line in compact view and background placement for themes with a banded layout.
- The asset browser builds its directory tree and search results from the index and displays file versions. AKE Data Tool can extract Prefabs using editable container patterns, publish them to the local public directory, and sync the files and their index through Asset Upload.

### v1.4.0

- The 35 main pages and 14 pages under Misc now use Vue 3. Page components load when you open a module.
- Desktop and mobile layouts are preserved. Bookmarked links still use `plugin` and `id` to open a module or entry.

### v1.3.11

- Regional Development now shows Core AIC Area dimensions, upgrade costs and prerequisites, and Depot Bus upgrades. Outpost Management shows protocol capacity by level. Related entries can be found through site search.
- Dungeons and Umbral Monument now use the battle script to identify high-difficulty spawners. If that link is missing or ambiguous, the page shows the enemy data it can confirm.
- Triaggelos Ⅷ is shown at level 100 with the corresponding spawn configuration. The recommended level is 90.

### v1.3.10 · AKEGF v1.0

- Added JSON Schemas and multi-character examples for unsigned v1.1 and signed v1.2 archives. [Specification](/?plugin=akegf&id=standard)
- v1.1 importers accept both v1.1 and v1.2. v1.2 importers require a v1.2 archive with a valid RSA signature. Select an import version to check compatibility. [Format validator](/?plugin=akegf&id=validator)
- Added a pull request template for registering a signing key. The public directory lists registered providers, key fingerprints and status. [Registration guide](/?plugin=akegf&id=validator) · [Public key registry](https://verify.akedata.wiki/)

### v1.3.9

- The [v0.3 draft specification](/?plugin=akegf&id=standard) includes a JSON Schema and multi-character example covering operator draws, weapon issues and gifts.
- The [format validator](/?plugin=akegf&id=validator) accepts pasted JSON and local files, reports field paths, and checks duplicate character groups and sequence IDs. The same page explains how to check a tool’s import/export round trip.
- [Partner projects](/?plugin=akegf&id=partners) lists supported versions and integration status. All four pages have direct links and follow the site language.
- Research articles, AKEGF documents and notices share Markdown rendering and syntax highlighting. Quoted paragraphs preserve line breaks.

### v1.3.8

#### Contingency Contract

- Added the available second-season indicator text, blackboard values, and Buff mappings. Selecting indicators updates applicable enemy Buffs and calculable attributes.
- Fixed enemy configurations from different contracts being mixed and variant bonuses being duplicated when toggling indicators.
- Unavailable indicators and blackboard entries without identified Buffs remain unresolved. Dynamic and conditional effects remain subject to in-game behavior.

#### Enemy attributes and dungeons

- Apply enemy variant modifiers before Buffs. Bonuses in the same multiplier zone are added, while final multipliers are multiplied separately.
- Updated attribute calculations and displays in Enemies, Dungeons, Contingency Contract, Umbral Monument, and War Echoes. Formula details retain the distinction between variant and Buff stages.
- Added settings to choose displayed enemy attributes and improved defaults, missing attributes, and reset behavior.

### v1.3.7

#### Contingency Contract

- Added first-season indicator value data, restoring parameters in indicator descriptions and related previews.
- Unavailable parameters are shown as unresolved, while the page remains available if its value file cannot be loaded.
- Contract value files use the asset index for versioning and are loaded by contract.

#### Data and asset loading

- Supported TableCfg and JSON requests can show a dismissible notification in the upper-right corner with the missing file names. The notification can reappear when reopening a page or entry.
- When TableCfg requests fail, other loaded data remains available where possible. JSON details retain each module's existing error state. Expected 404s for files marked optional and cancelled requests do not trigger a missing-data notification.
- Adjusted initial data-source routing to reduce requests for navigation icons and other assets against the website domain.

### v1.3.6

#### Yuanyuan Villa

- Combined Inn Management and Farming into the visible Yuanyuan Villa module, placed after Dijiang.
- Browse recipes, drinks, themes, operator bonuses, expansions, milestones, animals, crops and other categories directly from the sidebar. Each category displays all its entries.
- Recipe and drink cards show icons, cooking time, prices, categories, traits, ingredients and unlock conditions. Prices use the currency icon.
- Theme cards show theme artwork, popular choices, descriptions, bonus objectives, menu requirements, rewards and properties. Fixed dish-category icons inside descriptions.
- Combined kitchen operators and kitchen skills into Operator Bonuses, presenting hobby and attribute rules without per-operator numerical bonuses.
- Unified the remaining cards across all three themes, removed duplicate descriptions and obsolete notices, and removed the star-rating category and requirement-based dish lookup.
- Fixed category-view loading failures. Detail cards render in cancellable batches to reduce main-thread blocking when entering or switching categories.

#### Navigation and loading

- Moved the battle-hand catalogue into Miscellaneous as Baiqu Martial Exhibition and made it visible, retaining compatibility with existing entry links.
- Made the Industrial Technology Tree visible after Regional Development.
- Removed idle background preloading of other modules after opening the website. Modules now load when requested.

#### Search and interface

- Module-local search supports full pinyin, prefixes and initials: `hy`, `hongy` and `hongyuan` can match “宏愿”. Global search retains its existing matching behavior.
- Fixed the Research sidebar failing to collapse.
- Continued unifying directories, details, cards and filters, and updated module ownership and search navigation.

### v1.3.5

#### Model previews

- Added an on-demand model preview in operator details.
- Updated the model viewer to download resources per animation, refined animation and rendering presentation, and improved compatibility with some alpha-tested and depth effects.

#### Interface and interaction

- Unified detail headers, sections, cards, state messages and voice-player components, with presentation and interaction improvements for Combat, Buffs, Dungeons and War Echoes.
- Improved Industrial Technology Tree nodes, connections, item icons and facility links. Its entry remained hidden in this version.
- Reorganized the battle-hand catalogue into category directories and category-wide cards while retaining links to individual records. Its entry remained hidden in this version.

#### Data relationships and research

- Added source references for archive reading content, refined the boundary between archives and missions, and updated related search navigation.
- Improved Contingency Contract indicator and value relationships, explicitly marking unresolved values as unavailable.
- Added Contingency Contract Buff analyses v3 and v4 and an analysis of enemy special attacks. The research documents distinguish candidate indicators and predictions from confirmed data.
- Added a data API guide for individual developers covering version manifests, game data and asset indexes.

### v1.3.4

#### Dijiang

- The Dijiang module is now visible after Baker and before Miscellaneous.
- Browse the Control Nexus, Manufacturing Cabin, Growth Chamber, Reception Room and Credit Exchange, including upgrade costs, unlocks, production recipes, products and logistics skills.
- Added room, item and logistics filter icons. Room symbols are centered, and directory accents match their backgrounds across all three themes.
- Simplified the directory by removing categories, its heading and entry counts. Room details no longer display raw configuration.

#### Logistics skill filtering

- Added a dedicated entry with grouped operator portraits, unlock conditions, rooms, skill icons and effects.
- Filter using room-specific effect and product buttons, including cultivation categories, manufacturing materials and individual clues.
- Search by keyword, hide unrelated skills, show only the highest level per skill slot, or reset filters.
- Effect values come from structured skill parameters. Selecting a specific effect ranks operators by their highest matching value, from high to low.
- Clue probability skills are ranked by bonus tier, not final probability. Supplementary value badges appear only when hidden modules are enabled.
- Updated global search links for logistics skills and related filter data, with Chinese and English interface text.

### v1.3.3

#### Skill node graph

- Merge equivalent subgraphs across timeline entries and branches to reduce repetition while retaining access to each original location and its parameters.
- Toggle node categories directly from the legend. Required predecessor paths and conditions remain visible, and equivalent subgraphs are merged after category filtering.
- Display conditions as inputs on the left of their consuming nodes, with improvements to automatic layout, connections and legend styling.
- These changes affect graph presentation only; original skill configuration remains unchanged.

### v1.3.2

#### Combat and Buff data

- Combat and Buff modules are now visible in navigation, after Medals and before Umbral Monument.
- Added a complete skill logic graph showing action order, branches, and resource references. Node colors distinguish action types, and selecting a node opens its details on the right.
- The graph and timeline share a vertical workspace. Collapse the timeline or drag the divider to resize them; use the top controls to switch between core metrics, the graph, key information, and debugging information.
- Core metrics group hit volumes, effect centers, and sources by related effect. Static skill attribute modifiers now show values from the selected level's blackboard, with missing parameters explicitly marked as unresolved.
- The logic graph represents skill configuration, not an actual combat run or final damage calculation.

#### Advanced data links and interface

- Added View advanced data buttons for Character skills, talents and potentials, Weapon attributes, Equipment set effects, and associated Enemy Buffs, linking to Combat or Buff details.
- Buttons appear to the right of the corresponding name. When multiple skills or Buffs are associated, the button opens the first one.
- Unified dark icon backgrounds for Combat and Buff skills, improved workspace use and node detail placement, and updated Chinese and English interface text.

### v1.3.1

#### Character and Weapon previews

- Preview Characters and Weapons now appear in their respective modules with a Preview label and priority in the listings. Character entries show associated Weapons with their icons.
- Character preview details show associated Weapons, available skill information, and materials by growth stage. Unavailable voice actor, primary/secondary attribute, and large portrait fields are omitted.
- Weapon preview details show Weapon Attributes and materials by stage, without target level or the large side illustration. Missing material acquisition information is labeled as unavailable.
- Global search now indexes preview tables and related information, with direct navigation to the corresponding module entries.

#### Growth materials and section hierarchy

- Regular Character and Weapon details now include a Training Materials section listing required items and quantities by stage.
- Reorganized Character gift stages, Weapon recommendations, and growth expectations under their related sections.

### v1.3.0

#### Loading and navigation

- Reduced sequential waits for version metadata and scripts so the home page and navigation can appear sooner.
- Load larger dependencies, including model rendering and image export libraries, on demand instead of during home page startup.
- After the page finishes loading, preload non-hidden module pages and scripts one at a time during idle periods, including Misc submodules. Preloading pauses while foreground content is loading; scripts run only when a module is opened.
- Reuse local data and browser caches. Versioned TableCfg files, images, and static resources now have a browser cache lifetime of 180 days to reduce repeated downloads.
- Unified CDN cache policies for the production and beta sites. Fixed stale data manifests being cached too long, while retaining short metadata cache lifetimes and force refresh support.

#### Global search

- Added a search box at the top of the sidebar. Search automatically by name or text, with support for IME composition.
- Results are grouped by module and entry, with direct navigation for confirmed matches.
- Unresolved results retain diagnostic hints instead of treating candidate modules as confirmed matches. Hidden-content and access-token restrictions remain in effect.

### v1.2.21

#### Guide image generator

- Updated the horizontal reference template in the guide image generator, with support for horizontal and vertical guide images.
- Edit character information, skills, weapon and equipment recommendations, potential gains, and distribution charts with a canvas preview.
- Export PNG images and import or export configurations to save guides and continue editing later.

#### Home page and Assets directories

- Updated the home page announcement button, module selection entry, and information layout.
- The data update countdown stops displaying after its target time, while the update reason remains visible.
- Improved the layout of Assets directories containing a single folder.

#### Stat calculations

- Shared stat calculations now apply raw attribute overrides before other modifiers.
- Repeated overrides of the same type retain the final override value. Raw-value details show the override step and subsequent calculation.

### v1.2.20

#### Archives and investigations

- Added an Investigation view that groups related archive records with their analysis and administrator notes. It does not depend on a player account or show collection progress or rewards.
- Investigation entries display archive content beside its notes. Archive titles link to the original record and follow the global new-tab setting.
- Archive details now offer a “View in OEM” action based on the record's Logic ID.
- Investigation groups, records, and notes participate in version comparisons.

#### Version comparison and Assets

- The new “New label data range” setting supports game-version changes, hotfix changes, or hiding New labels. Assets and other data modules use the same comparison range.
- “Show data changes between versions (experimental)” has moved to the Game Data settings section.
- Assets no longer requires a Token. The Game Map quick jump now points to `public / images/assets/beyond/dynamicassets/gameplay/ui/sprites/levelmap/levelmapchunks`.
- Fixed IndexedDB cache reads so cached data is not repeatedly fetched over the network when the database takes longer to open.

#### Season Tower and Dungeons

- Season Tower loads the selected season's data on demand instead of requesting all seasons on entry.
- Enemy stat displays in Season Tower and Dungeons now follow the Contingency Contract presentation and distinguish modifier sources.
- The Contingency Contract overview now shows availability status and dates. Conflict messages no longer expose internal IDs outside Hidden Mode.

### v1.2.19

#### Entry navigation and page experience

- Browser titles now follow the active module and entry, so each tab identifies the content currently being viewed.
- Added an “Open entries in a new tab” global setting, enabled by default. Start-page entries and cross-module links follow this setting, while left-sidebar navigation remains in the current tab.
- Added cross-module navigation for related recommended weapons, activity and mission rewards, upgrade materials, skills, Buffs, enemies, dungeons, shops, regions, and Baker attachments.
- Entry links inherit their surrounding component's normal typography and color instead of using the browser's default blue and underline.
- Enemy cards in Dungeons, Crisis Calculation, and Season Tower now navigate only from the portrait. Stat values, raw-value details, Buff popovers, and other nested controls keep their original interactions.

#### Character and Archive voices

- Character and Archive voices support Chinese, Japanese, English, and Korean. The Character language selector is placed directly above the voice records.
- Voice assets automatically fall back through `cn.endfield.fffdan.com`, `cn2.endfield.fffdan.com`, and `endfield-assets.fffdan.com`, using the current page protocol.

#### Medals

- Fixed the loading and display of medal plating icons, conditions, details, and progress.
- Medals with timed-clear plating requirements now show those requirements correctly.

#### Data presentation and maintenance

- Regional Development and Typhoea's Shooting Range no longer expose internal IDs when Hidden Mode is disabled; missing names and relations use recognizable interface labels.
- Adjusted the order of several modules and updated the sponsor list.

### v1.2.18

#### Regional development

- Added the Regional Development module with growth requirements, mineral output, level descriptions and rewards, outpost management, and regional facility upgrades.
- Mining-point details show the area, mineral quantity, purity, and calculated output per minute, with New markers and “View on OEM” location links.
- Outpost management lists each level, required development, traits, and material exchanges. Regional facilities show dispatch-coupon upgrade costs, descriptions, and rewards by level.
- Region-level output, mining-point details, outpost management, and regional facility levels are independently collapsible and start collapsed.

#### Characters and special voice lines

- Character voice records now include special contextual lines such as squad changes and Operator switching, combining `ResponsiveDialog` and `AIBarkText` text while removing duplicates already present in regular profile voices.
- Special voices without a matching transcript display a consistent unavailable-text message.
- Restored Logistics Skill room filters on the Character start page. While a filter is active, cards show two Logistics Skill icons with hover descriptions; otherwise they show the character's primary and secondary ability icons on dark backgrounds.

#### Recruitment history

- Added Character Recruitment and Arsenal Recruitment history tables with banner start dates, end dates, and durations.
- Added a timeline spanning the earliest through latest banners, divided into weekly intervals at 20 pixels per week.

#### Weapons and equipment

- Weapons can be filtered by Ability, Attribute, and Series Skill terms, with term mapping corrected against `GemTable`. Three-star weapons are excluded from term filtering.
- Equipment can be filtered across all three term dimensions for gold-rarity individual pieces. Filtered results use individual equipment cards with corrected attribute-type and name mappings.
- Added Refining Recommendations that select same-slot materials with higher initial values for the matching sub-attribute. The compact popup distinguishes better matches from the self-item fallback.
- Equipment filters are collapsible, with improved spacing and a narrower recommendation popup.

#### Sidebars and interface

- Completed resize registration for standard directory modules, fixing sidebars that could not be dragged in modules such as Assets and Regional Development.

### v1.2.17

#### Miscellaneous

- Added a Recipe Flow Viewer with item-name and item-ID search, upstream production recipes, and immediate downstream uses.
- The flow combines machine, manual, hub, equipment, spaceship-cabin, fuel, power, mining, and fluid production relationships, with expandable alternative and repeated recipes.
- Flow diagrams support zooming, panning, fullscreen viewing, and PNG export; selecting an item continues the trace through a new recipe chain.

#### Rich text and skill popups

- RichTextStyleTable colors now follow the site theme: light and eye-comfort modes use the first slot, while dark mode uses the second slot.
- The Character Skill Popup Generator always uses the second slot for rich-text colors, icons, and scale, matching its dark game-style popup.

#### Startup and routing

- Fixed the first-load refresh that occurred near completion when the Service Worker first took control of a new user's page.
- `plugin/id` deep links are preserved during startup and reload, with compatibility for legacy `v2_*` module links.
- Fixed module-manifest failures being shown as 404 pages and stopped 404 handling from erasing the original route.

#### Other

- Updated the site domain embedded in image watermarks to `AKEData.wiki`.

### v1.2.16

#### Archive

- Added the “Map Text” and “Task Text” categories for in-game map interactions, environmental investigation text, and entries from `PrtsReading`. Each dialogue segment is shown as an independent entry named after its first sentence.
- Archive start and directory views now support collapsible filters for region and archive type. Directory and card subtitles consistently show “region · content type”.
- Archive navigation uses a flat entry layout, and returning to the start page preserves the search, filters, and scroll positions from before opening an entry without forcing a page reload.
- When Hidden Mode is disabled, in-game archive, entry, content, reading-item, and LevelScriptData identifiers remain hidden.

#### Version differences and text resolution

- Archive data in Latest continues to compare against the final Hotfix of the previous major game version; Map Text uses `DialogTextTable`, while Task Text uses `PrtsReading` for change detection.
- Fixed false “Modified” badges caused by filling in localized task titles or subtitles when the underlying content did not change.
- Fixed the missing link between `text_` content IDs and their matching `radio_` entries, restoring the body and transcript for entries such as “Regarding the OP-α Recon Report”.

### v1.2.15

#### Character icons and skill popups

- The Character Icon Generator now includes a `1024 × 1024` preset and custom width and height controls. With aspect-ratio locking enabled, the other dimension follows automatically; non-square canvases keep the original composition proportional and centered.
- The Skill with Attributes layout now selects background assets from the skill type and damage attribute, with independent toggles for the skill, background base, skill-type background, attribute color, character icon, rings, and decoration layers.
- Added a Character Skill Popup Generator with game-style rich text, link icons, skill parameters, branch skills, ultimate costs and cooldowns, plus leveled character talent and attribute nodes.
- Skill popups support editing original text and background images. While editing is enabled, preview and exported images receive a hidden locator watermark, and a separate Image Watermark Decoder is available.
- Watermark embedding and decoding now prioritize the image center, use stronger frequency-domain quantization, and retain a full-image fallback scan. The decoder accepts both selected files and pasted images.

#### Asset module

- Asset versions now parse both the game version and the Hotfix suffix after `@`. New-content detection uses the highest complete asset version instead of ignoring Hotfix differences.
- Added localized aliases for game Sprite directories. The asset directory, tree, quick jumps, and folder cards now show easier-to-recognize asset categories.
- New-content badges are shown at both folder and file level, and new items are prioritized in directories, search results, and file lists while preserving the selected file within its priority group.
- Quick jumps and the asset directory can now be collapsed independently on desktop and mobile, with consistent grouping on root and directory pages.

### v1.2.14

#### Asset module improvements

- Asset files now receive a “New” badge based on the highest valid game version in the unified asset index. Both new paths and overwritten existing paths in the current version are marked.
- Added a synchronized “New only” filter for desktop and mobile, filtering file cards, directory branches, and search results together.
- Added “Game icons” and “Game map” quick jumps on the root page and in both desktop and mobile asset directories.
- Version detection uses only the game version before `@` in each `version` value. The `1.4.4` baseline is not marked as new, and Hotfix values do not create separate version groups.

### v1.2.13

#### Unified asset index and Asset module

- Added a token-protected Asset module for browsing remote image and Json directories, previewing images, and downloading files.
- Remote `asset-sync-index` now describes image and Json revisions independently from the TableCfg game-data version in `version.json`.
- Asset synchronization no longer depends on `manifest.json` files inside Json directories; the runtime no longer generates local or remote manifests.

#### Data-loading architecture

- Startup scripts and dynamically loaded module scripts are prefetched in parallel and executed in their original order, reducing serial network waterfalls.
- Added a bounded-concurrency data loader with request deduplication, priority scheduling, batched Table loading, shared cancellation waits, and loading statistics.
- Large JSON payloads are parsed in a Worker. Text tables now look up localized values with Chinese fallback on demand instead of expanding a full merged copy.
- IndexedDB now gets only a short opportunity before a request proceeds to the network, and cache reads and writes are batched. Progress rendering is frame-scheduled.
- Service Worker registration runs in the background and no longer blocks the initial page.

#### Stability fixes

- Fixed dynamically prefetched module scripts being executed before their source Promise had resolved.
- Fixed the asset-index revision from being incorrectly coupled to the TableCfg `sharedRevision`; the two independent data-version systems no longer conflict.

### v1.2.12

#### Characters and skills

- Character directory entries now show weapon-type icons, and character details include a matching weapon-type tag.
- When hidden mode is enabled, raw fields for skill groups containing multiple skills now appear beneath the description of the skill they belong to and use the next description depth.
- In the Chinese interface, hidden field names are tokenized only at underscores and numeric suffixes, and the provided term explanations are assembled beneath the original field name. Concatenated fields without underscores are left intact.
- Cooldown, ATB, and ultimate-energy cost fields are omitted when every level is `0`, including hidden `atb` and `usp` fields.

#### Events

- Event details now include the in-game instructions from `InstructionBook`.
- Added reward details for check-ins, level rewards, event tasks, score milestones, return events, character trials, anniversary stages, and new-player benefits while retaining existing event and stage rewards.
- Supplemental instruction, reward, item, stage, and dungeon tables are loaded only after the matching event detail is opened. The event landing page no longer requests them in advance.
- Event overview images are now aligned to the right while preserving their original aspect ratio and existing display size.

#### Sidebars and resource versions

- Reduced the minimum width of the main and module sidebars. Entries with icons switch to icon-only display at narrow widths, and main-sidebar icons no longer disappear when the sidebar is collapsed.
- Added independent CSS versions for the light, dark, and eye-comfort themes in `version.json`, allowing unchanged theme resources to remain cached.

### v1.2.11

#### Secondary navigation and shared interface

- Rebuilt secondary navigation across the main query modules with consistent item layouts, active states, counts, version-change markers, search, filters, and desktop/mobile interactions.
- Introduced a shared interface layer for buttons, inputs, selects, switches, filters, cards, states, and tables, reducing visual and behavioral differences between modules.

#### Settings and presentation

- Redesigned the global settings and site announcement dialogs with clearer grouping and consistent light, dark, and eye-comfort themes.
- Standardized loading, empty, and error states. Shared table headers and body content are now centered by default.

### v1.2.10-1

#### Archive version comparison

- Only when using `Latest` data, Archive compares against the final Hotfix of the previous game version. Archives added in the current version are pinned and marked globally on the start overview and within their directory categories, while new entries appear first inside groups. Fixed historical versions do not show new-entry markers.

### v1.2.10

#### Archive

- Added the public Archive module. Its start page brings every in-game archive together with medium and category directories, full-text search across documents and transcripts, and archive-group deep links.
- Details render game-styled rich-text titles, illustrated documents, and original archive images. Images with protagonist variants can switch between the female and male versions.
- Multimedia archives currently provide line-by-line text transcripts only; this release does not load or play audio.

#### Browsing and display

- Archive directories work on desktop and mobile, with browsing and scroll-state restoration when returning to the module and long-image export for details.
- Improved rendering for redacted rich-text marks and standardized missing-image handling for archive icons, document images, and decorative images.

### v1.2.9

#### Miscellaneous and task center

- Added an independently extensible Miscellaneous module. Its first tools cover weekly tasks, Protocol Pass tasks, and activity tasks for Simulation Training, Contingency Contracts, Racing Dungeons, and Tournament completion.
- Protocol Pass tasks can be filtered by week and now show every level across all three reward tracks.

#### Icons and acquisition data

- Added a character icon generator for selecting a character and skill, previewing the composite, and downloading it as a PNG.
- Shops now expose unlock requirements and Material Dispatch levels, while equipment details include shop, mission, and map template-box sources. OEM map links are derived dynamically from LevelData only after they are clicked.

#### Experience and stability

- Standardized the fallback shown when images fail to load, and fixed independent Miscellaneous scrolling, mobile controls, and several task-reward layouts.
- The new combat-data module `v3_skill` and Buff-data module `v3_buff` remain under validation and are not available in this release.

### v1.2.8

#### Sidebars and layout

- The main sidebar and each module sidebar can now be resized by dragging, with their adjusted widths saved separately. At narrow widths, entries with icons collapse to icon-only mode, while entries without icons keep their names for identification.
- Global Settings and long-image export now occupy a dedicated bottom area and no longer overlap the module list.

#### Browsing state

- During the same browsing session, returning to a module restores its previously open page, item, and scroll position.
- Detail scroll positions are stored separately for different items in the same module. Refreshing the page clears these temporary states and returns to the starting page.

### v1.2.7

#### Dungeons and activities

- Dungeon details now show repeatable fixed and random rewards that consume Sanity, separately from first-clear rewards.
- Activity blocks on the overview timeline now use their exact start and end timestamps instead of being aligned to whole days.

#### Overviews and image assets

- Character overview cards and the sidebar now show element and profession icons, with recalibrated element colors and profession icons selected by the character's profession ID.
- Removed rarity-star labels from Character and Weapon overviews and danger-level labels from the Enemy overview. Filters, sorting, and detail data are unchanged.
- Rich-text inline icons, term-link icons, and link-tooltip icons now resolve through the active data origin, fixing missing `data.akedata.wiki` hosts and malformed `//public/...` paths.

### v1.2.6

#### Baker communications

- Added the Baker module for browsing complete Operator, contact, and group conversations, with type filters, full-text search, and URL deep links.
- Multiple conversations with the same contact now appear as separate sidebar entries, and dialogue choices can switch the following branch.
- Added text, picture, item and mission attachments, system messages, reactions, and image rendering for `sns_emoji` choices, with improved avatar, scrolling, desktop, and mobile layouts.

### v1.2.5

#### Image assets and uploads

- Image assets now keep their original directory structure under `assets/beyond/dynamicassets/gameplay`, and all modules request them from the new paths.
- Fixed missing assets caused by beyond-sdk directory matching and incomplete internal mappings, including exact separation of `charremoteicon` from similarly prefixed directories such as `charremoteicon700`.
- AKE Data Tool now supports uploading images, Json data, or both. It checks the entire R2 bucket's current and projected peak size before and after syncing, and blocks uploads at 10 GB.
- Module HTML and JavaScript use `pluginversion` and `jsversion` independently, so unchanged resources continue to use the local cache.
- Baker module development is not included in this release and has been postponed to `1.2.6`.

### v1.2.4

#### Shop module

- New Shop module (`v3_shop`) covering all in-game stores: regional exchanges, quota redemption, credit trading, cash shop, and Weapon Exchange.
- Weapon Exchange includes a "Weapon Rotation" page with current weekly/daily weapons, live countdown, next-batch preview, and a full rotation calendar table.
- Weapon claim products display gacha pool contents with weights; 6-star weapons are expanded by default.
- Discounts shown as `-xx%` (remaining percentage).

#### Other

- Added items in version comparison are always highlighted with a green "New" badge and pinned to top.
- Missing baseline tables now fall back gracefully to empty data for all modules.
- Internal IDs are hidden when "Show hidden modules" is off.

### v1.2.3

#### Modules and visibility

- The Missions module is temporarily hidden and marked “In development.” The BuffData, SkillData, and SpawnerConfig debug modules are now disabled, and the Echoes of War entry description has been updated.
- Character, equipment, activity, Buff, and other internal IDs are hidden unless “Show hidden modules” is enabled. Raw values and calculation formulas are now always available.
- Attribute modifiers are grouped by source, such as spawn, Buff, and stage bonuses. Attribute Buffs in the Enemy module now participate in calculations; when hidden mode is off, Buff IDs and Buffs without attribute effects are not shown.

#### Enemies and game modes

- Dungeons, Contingency Contract, and Echoes of War now share one enemy renderer for level stats, spawn Buffs, and modified results. All three use the new elemental resistance attributes (94–99), while legacy coefficients (80–85) are no longer shown.
- Echoes of War rotations can be expanded or collapsed and use border colors for active, upcoming, and ended states. Only active rotations open by default, with only the highest-difficulty enemy configuration expanded in each rotation.
- When all three difficulties of a stage share the same trait and trait-bonus descriptions, those descriptions appear once before the difficulty list. Different descriptions remain attached to their respective difficulties.
- Fixed `v2cc-term-param` rendering in Contingency Contract. Activity configuration is collapsed by default, and mission unlock conditions are hidden.

#### Activities and interface details

- The Activity landing page now includes a calendar timeline showing start dates, end dates, and status. It provides date tooltips, keeps off-screen titles at the visible left edge, and displays height-filling activity icons aligned to the right. Returning through the module Home button now rerenders the timeline correctly.
- Fixed escaped line breaks in character and weapon skill descriptions. Equipment crafting now shows the default component icon beside the crafting-cost button.
- Long-image export has left testing and is enabled by default. Exports from every module omit the sidebar and use the correct module or page filename.

#### Data loading and announcements

- Persistent TableCfg caches now change only with the Hotfix. Json and images use an independent shared-data revision and are no longer reloaded because the site version or Hotfix changed.
- Announcements now render Markdown headings, lists, inline code, and related syntax correctly. The About page and README also add the Endfield Yituliu data partner link.

### v1.2.2

Raw values and calculation formulas now open in a persistent popover when a value is clicked, replacing delayed hover tooltips. Clicking another value switches the content; clicking blank page space or pressing Esc closes it. The popover repositions on scrolling and resizing, supports mobile and keyboard interaction, and does not add new visual styling to the values themselves.

Fixed module-level parent click handlers preventing real mouse clicks from opening the popover. Also fixed skill raw values for `chr_0032_lizhiyan` appearing as `[object Object]`.

### v1.2.1

Fixed an issue where some game images could incorrectly be requested from `www.akedata.wiki` after switching modules or after the Service Worker was suspended and restarted. Image paths are now synchronously rewritten to `data.akedata.wiki` when inserted into the page, covering dynamic HTML, image attributes, `srcset`, posters, and inline backgrounds.

The Service Worker now restores the data origin and shared-data revision from its registration URL and completes configuration during application startup. Its image-routing state therefore survives browser termination and restart of the worker. The site icon is also loaded directly from the data origin.

Added `LevelScriptData` enemy parsing to stat calculations in Dungeons, Contingency Contract, and Echoes of War. The site now reads enemies, levels, and spawn Buffs defined directly in scripts, as well as conditional Buffs applied through spawners. Enemy stats are therefore calculated correctly even for stages without SpawnerConfig. Contingency Contract tag-Buff preloading and stat recalculation after tag changes were also fixed.

Improved raw-value tooltips. Values without a gameplay calculation change continue to show their original value, while values modified by stat modifiers, Buffs, contract tags, or expressions now show the source value, substituted parameters, complete calculation formula, and final result. Formula tracing covers Dungeon, Contingency Contract, Echoes of War, and Enemy stats, as well as calculated descriptions for characters, weapons, equipment, and items.

### v1.2.0

Added cross-version data comparison. When `Latest` is selected, the site automatically compares it with the final Hotfix of the previous game version. New entries are always prioritized and tagged; modified-entry tags and detail Diff can be enabled with the experimental global setting, which is off by default.

Detail Diff compares only information actually rendered on the page, showing removed content in red and added content in green while ignoring hidden fields. Activities are excluded from new-entry detection. Equipment and medals are compared by their individual IDs, with containing sets or categories tagged as well. New status is shown only by tags, so card outlines continue to follow rarity colors.

### v1.2.0-pre2

Updated the complete Attribute mapping, added IDs 93–100, and synchronized `maps.json` across all 14 languages.

Enemy and dungeon modules now use the new elemental resistance parameters (IDs 94–99). Legacy resistance scalar IDs 80–85 are no longer shown in related stat cards, modifier summaries, or Buff tooltips, preventing duplicate entries and incorrect values.

### v1.2.0-pre1

Separated game data from the website code. TableCfg, Json, and image assets are now stored in Cloudflare R2 and delivered through data.akedata.wiki and the EdgeOne CDN. Added a data manifest and version selector for switching between Latest and multiple game/Hotfix versions while preserving the selection. Only TableCfg is versioned; Json and images remain shared data.

Added a configurable data request origin and an R2 synchronization script. The script can derive the game and Hotfix versions from an official Hotfix URL or accept manual input, publish TableCfg/Json/images together, update shared data only, control whether a release becomes Latest, and run a dry-run before uploading. In debug mode, Latest uses local Live Server data while pinned versions continue to use production history.

Also isolated caches by data origin and version, and moved the image-proxy Service Worker to the site root to prevent stale data after version changes, reloads, or source switches. This is the first prerelease of AKEData 1.2.0.

### v1.1.9

Added the permanent challenge feature page “Echoes of War,” with season and rotation views for stages, difficulties, rating titles, merit rewards, and official instructions. It also displays enemy waves, spawn-position maps, spawn buffs, and level-adjusted attributes, with wave switching and linked map highlighting.

### v1.1.8

Added debug mode and forced web-cache refresh; fixed character attribute nodes and development-cost parsing based on item descriptions; switched activity types to ActivityTagTable; moved rich-text styles and terms directly to TableCfg; and added sidebar home buttons to modules with landing pages.

### v1.1.6

Added site announcements and an update countdown, adapted Arcane's dual-form skill sets, improved loading messages, and removed many deprecated v2 modules.

### v1.1.5

Launched the multilingual framework, enabling language switching for the UI, modules, filters, and data mappings, with the first multilingual resources included.

### v1.1.4

Fixed version parameters for data requests, separated refresh versions for app assets and public data, and unified page cache and service worker version checks.

### v1.1.3

Added consumable effects and crafting recipes to the item module, including material-output relationships, detail styles, and corresponding v3 data adapters.

### v1.1.2

Added grouped card overview entries for characters, weapons, enemies, equipment, activities, items, dungeons, achievements, research, and other modules.

### v1.1.1

Reworked item category filters with collapsing and result counts, while improving request deduplication, IndexedDB caching, and data loading progress displays.

### v1.1.0

Launched the v3 data adapter layer based on TableCfg and Json for major query modules, with module disabling and large data file caching.

### v1.0.31

Previously added Chinese-English UI and data directory switching with related internationalization settings, but fully rolled it back and did not retain it at this stage.

### v1.0.30

Added a unified request cache wrapper and switched pages to akeFetch, reducing duplicate requests and improving loading logic when changing modules.

### v1.0.29

Moved inline scripts from the home page and modules into plugin/js, centralizing routing, settings, stat calculations, and module controllers.

### v1.0.28

Added raw-value tooltips for most module parameters, and fixed enemy HP calculations and the display of All Damage Reduction.

### v1.0.27

Added enemy-wave visualization to Contingency Contract with spawn coordinates, wave switching, and linked highlighting, while correcting merged statistics for repeated waves.

### v1.0.26

Added enemy stat inspection to Contingency Contract, calculating and displaying actual stats from level, spawn Buffs, and selected contract tags.

### v1.0.25

Preloaded and opened the Token-restricted Contingency Contract module with season search, tag conditions, conflict checks, scoring, rewards, missions, and shop displays.

### v1.0.24

Updated character v2 skill displays, corrected the order of combo and ultimate skills, and retained key parameters such as cooldowns and energy costs.

### v1.0.23

Officially opened the research module, enhanced Markdown, code highlighting, indexes, anchor navigation, and image previews, and added mechanics research articles.

### v1.0.22

Added access restrictions for modules and content using access Tokens, with Token persistence, bulk addition and clearing, plus protected content preloading.

### v1.0.21

Added Physical Anomaly Damage and Arts Anomaly Damage coefficients to the character v2 stat growth table, with precision varying by display mode.

### v1.0.20

Reordered and renamed some detailed enemy stats, moved interruption resistance and execution entries earlier, and standardized damage bonus tag wording.

### v1.0.19

Added equipment ID display, reorganized character, weapon, and equipment v2 styles, and fixed stat colors and growth value selection.

### v1.0.18

Added deep links for modules and entries, synchronized the address bar during navigation, handled hidden or missing content, and improved character stat modifier type displays.

### v1.0.17

Officially launched weapon v2 with weapon search and detailed displays for level stats, ascension materials, potentials, and skills.

### v1.0.16

Officially launched equipment v2, showing parts, primary and secondary stats, set skills, crafting recipes, precision forging guarantees, and enhancement details by set.

### v1.0.15

Officially launched dungeon v2 with series, reward, and enemy details, parsing SpawnerConfig and Buffs to show waves and modified stats.

### v1.0.14

Officially launched enemy v2 with search, mobile lists, level stats, enemy variants, stat modifiers, resistances, and stagger information.

### v1.0.13

Officially launched character v2, rebuilding stats, skills, talents, potentials, and growth information while fixing traits, images, and node displays.

### v1.0.12

Enhanced the SkillData v2 timeline with action filters, conditional branch flowcharts, node visibility, and frame-duration tooltips, while fixing some enemy values.

### v1.0.11

Added a hidden SkillData v2 debug view that presents skill logic through timelines and action nodes, with search and raw data viewing.

### v1.0.10

Continued the character v2 rebuild by creating the new character detail view, integrating complete character data, and improving field mappings and display structure.

### v1.0.9

Added the SpawnerConfig query module for browsing spawner data by scene and configuration, and adjusted the BuffData and SkillData query entries.

### v1.0.8

Added BuffData and SkillData query modules with manifest browsing, search, and detail views, providing access for underlying combat data research.

### v1.0.7

Added activity information queries, adjusted default character tag displays with support for Rossi's special tags, and added site traffic statistics.

### v1.0.6

Added a sponsor list and related styles to the About page, improving the display of project acknowledgments.

### v1.0.5

Completed mobile adaptation for major modules including characters, weapons, enemies, equipment, items, dungeons, and achievements across all three themes.

### v1.0.4

Added filters to character, weapon, and item modules and rebuilt list filtering areas to improve searches across large numbers of entries.

### v1.0.3

Added the item query interface and registered the item module, supporting item lists, details, and related basic information.

### v1.0.2

Added skill icons and base skills to character pages, including facility types, skill levels, descriptions, and unlock conditions, while fixing related data.

### v1.0.1

Fixed abnormal displays of fixed enemy stat data and improved the corresponding enemy information on dungeon pages.

### v1.0.0

Officially launched AKEData 1.0, completing major dungeon query improvements and raising the project version from 0.99 to 1.0.
