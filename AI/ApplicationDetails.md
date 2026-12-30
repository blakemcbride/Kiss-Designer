# Kiss Designer - Application Details

**Important: This file must be kept up to date whenever significant changes are made to the application. Any new features, architectural decisions, or design patterns should be documented here immediately.**

## Overview

Kiss Designer is a browser-based visual HTML page designer built on the KISS framework. It provides a drag-and-drop interface for composing page layouts using KISS framework custom controls and layout containers. The designer operates entirely on the frontend with no backend services (beyond login/authentication).

## Architecture

### Frontend Only
- No application-specific backend services exist
- All designer state is managed in-browser (JavaScript model)
- The only backend services used are the framework's built-in login/authentication

### Navigation Flow
1. `routes.js` has two routes: `/login` (`login.html`/`login.js`) and `/` (the Page Designer). Login is automatic — `login.js` sends hardcoded credentials (`user`/`password`) and goes on to `/`. The login page (`login.html`) is blank. The backend `Login.groovy` accepts any credentials.
2. Page Designer loads immediately as a **full-body replacement** (not into `app-screen-area`) because the three-panel layout needs the full viewport width.
3. The Framework screen still exists but no route leads to it. There is no Back button in the designer.
4. `PageDesigner.js` calls `DOMUtils.preventNavigation`, because a reload or the browser's Back button would lose the design.

### Kiss and Ports
- Kiss is `libs/Kiss.jar`; `src/main/frontend/kiss/` and `AI/KnowledgeBase.md` are unpacked from it by `bld` and must not be edited here.
- `portBase` in `Tasks.java` is 9000 (front end 9000, back end 9001). `start-electron.js` and the `file:` case in `index.js` name the back end's port too.
- There is no database, so `Tasks.java` includes no database drivers.
- `build-dist` packages Tomcat with `work/Kiss.war`, and takes the port from `tomcat/conf/server.xml`.

### File Structure
```
src/main/frontend/screens/
├── Framework/
│   ├── Framework.html          # Main menu with Page Designer + Logout buttons
│   └── Framework.js            # Navigation handlers
└── PageDesigner/
    ├── PageDesigner.html       # Full designer UI with inline CSS
    └── PageDesigner.js         # All designer logic (~1200 lines)
```

### Backend (Minimal)
```
src/main/backend/
├── Login.groovy                # Framework login service
├── KissInit.groovy             # Framework initialization
├── application.ini             # App configuration
├── DB.sqlite                   # SQLite database (not used)
└── CronTasks/                  # Framework cron (unchanged)
```

Note: All demo services (Crud, FileUpload, MyGroovyService, MyJavaService, MyLispService, OllamaQuery, Users, xxx, MyScript) and their corresponding frontend screens (Controls, RestServices, CRUD, Users, FileUploadScreen, Ollama) have been removed. The intro popup was also removed from the Framework screen.

## Page Designer - Detailed Design

### Three-Panel Layout
- **Left Panel (170px)**: Palette of draggable controls and layout containers
- **Center Panel (flex:1)**: Canvas where dropped controls are arranged
- **Right Panel (240px)**: Properties editor for the selected element

### Toolbar
Blue header bar with buttons: Undo, Redo, Save, Load, Clear

### Model Format
The designer maintains an ordered array of nodes in memory:
```javascript
[
  {
    nodeId: "n_1",        // Stable unique ID (n_ + counter)
    type: "text-input",   // Control type string
    attrs: {              // Type-specific attributes
      id: "",
      style: "",
      // ... other attrs depending on type
    },
    children: [...]       // Only present on container types (horizontal, vertical, popup)
  }
]
```

### Supported Control Types & Attributes

All controls have `id` and `style` attributes. Additional custom attributes per type:

| Type | Custom Attrs (value) | Custom Attrs (boolean) |
|------|---------------------|----------------------|
| `numeric-input` | min, max, decimal-places | dollar-sign, show-zero, required, money, no-comma, left-justify |
| `text-input` | minlength, maxlength | upcase, fixcap, password, required |
| `text-label` | text (content), for | |
| `push-button` | label (content) | |
| `date-input` | min, max | required, no-placeholder |
| `time-input` | min, max | required, zero-fill, no-placeholder |
| `drop-down` | default-option | required |
| `checkbox` | | |
| `radio-button` | group, value, button-style, label-style | align-horizontal, align-vertical, checked, required |
| `list-box` | size, default-option | multiple, required |
| `file-upload` | accept | required, custom |
| `grid` | | |
| `horizontal` | (container) | |
| `vertical` | (container) | |
| `popup` | width, height, title, title-id (container) | |

**Attribute types**: Value attributes serialize as `key="value"`. Boolean attributes serialize as valueless attributes (e.g., `<text-input required password>`). In the properties panel, boolean attrs render as checkboxes; value attrs render as text fields.

Note: Internal type names match KISS framework tags. Containers serialize to standard `<div>` elements with flex styling since KISS has no layout container tags. `text-label` and `push-button` store their display text as element content (KISS convention). Popup containers serialize to `<popup>` with `<popup-title>` and `<popup-body>` children. Popups can only exist at the top level — they cannot be dropped into other containers.

### Container Nesting
- Containers (horizontal/vertical) can be nested arbitrarily deep
- A vertical can go inside a horizontal and vice versa
- Circular nesting is prevented (can't drop a container into its own subtree)
- `findNodeLocation()` recursively searches the entire tree
- `isDescendantOf()` prevents circular drops

### Drag and Drop

**Palette to Canvas**: Items dragged from palette carry `palette:<type>` in dataTransfer. Can drop onto:
- Canvas background (appends to top level)
- Existing top-level item (inserts above/below)
- Container content area (appends as child)
- Existing container child (inserts before/after based on direction)

**Canvas Reorder**: Existing items carry `canvas-reorder` in dataTransfer and can be moved:
- Between top-level positions
- Into/out of containers
- Between different containers

**Direction-Aware Drop Indicators**:
- Top-level items always use vertical (above/below) positioning
- Container children check parent's `data-direction` attribute:
  - Horizontal containers: left/right indicators (uses clientX)
  - Vertical containers: above/below indicators (uses clientY)

### View System (Screen / Popup Editing)
The designer uses a view selector (`<select id="pd-view-select">`) in the canvas panel header to switch between editing contexts:

- **Screen view** (`currentView = null`): Shows all non-popup nodes on the canvas. Popups are hidden from the canvas but remain in the `nodes` model. Clicking canvas background deselects.
- **Popup view** (`currentView = popupNodeId`): Shows a specific popup's children on the canvas (as if they were top-level items). Clicking canvas background selects the popup itself, showing its properties (id, width, height, title, title-id) in the properties panel.

**Key behaviors:**
- Dropping a Popup from the palette in screen view auto-switches to that popup's view
- Dropping a Popup from the palette in popup view is blocked (no nested popups)
- The view selector lists "Screen" plus one entry per popup (labeled by title or id)
- Editing a popup's title in properties updates the view selector label in real-time
- Undo/redo validates the current view — if the popup no longer exists, resets to screen view
- Clear and Load reset to screen view
- `getTopLevelArray()` returns `nodes` in screen view or `popup.children` in popup view, used by drop handlers and `findTopIndex()`

### Selection & Properties
- Click any canvas item to select it (blue border highlight)
- Click canvas background to deselect (screen view) or select the current popup (popup view)
- Selected item's attributes appear as editable text fields in the right panel
- Property changes update the canvas in real-time
- Undo snapshot is taken on first keystroke per focus (not per character)

### Undo/Redo
- Full model snapshot on each structural change (max 50 entries)
- Ctrl+Z / Ctrl+Y keyboard shortcuts
- Property edits batch into one undo entry per focus/blur cycle

### Save/Load (File-Based)
- **Save** downloads a clean KISS-compatible HTML fragment (`page-design.html`) directly usable by the application. No wrapper, no runtime script, no designer metadata.
- **Load** opens a file picker, reads an HTML file, parses KISS tags, flex-styled divs, and `<popup>` elements back into the node model with fresh internal IDs. Unrecognized tags are skipped.
- For `text-label` and `push-button`, the display text is stored as element content (matching KISS convention), not as an attribute.
- For containers, the base flex properties (`display`, `flex-direction`, `align-items`, `gap`) are stripped on load to recover the user's custom style.
- Popup nodes serialize to `<popup>` with `<popup-title>` and `<popup-body>` children. The `<popup-title>` can optionally have its own id (via the `title-id` property) for runtime JavaScript access when the title is set dynamically.
- A page can contain any number of popups alongside regular controls and containers.
- No localStorage is used; all persistence is via HTML files
- Example saved output:
  ```html
  <div style="display:flex; flex-direction:row; align-items:center; gap:8px; width:600px">
      <text-input id="name" style="width:200px"></text-input>
      <push-button>Submit</push-button>
  </div>
  <popup id="my-popup" width="500px" height="300px">
      <popup-title id="my-popup-title">Edit Record</popup-title>
      <popup-body>
          <text-input id="popup-name"></text-input>
          <push-button>Save</push-button>
      </popup-body>
  </popup>
  ```

### CSS Class Naming Convention
All designer-specific classes use `pd-` prefix:
- `pd-canvas-item` - Any selectable/draggable item on canvas
- `pd-canvas-container` - A container item (horizontal or vertical)
- `pd-container-content` - The flex drop zone inside a container
- `pd-container-child` - A leaf child inside a container
- `pd-container-empty` - Placeholder text in empty containers
- `pd-selected` - Currently selected item
- `pd-dragging` - Item being dragged (opacity 0.4)
- `pd-drop-above/below/left/right` - Drop position indicators
- `pd-drag-over` - Highlight on valid drop targets
- `pd-delete-btn` - Red circle delete button (appears on hover)
- `pd-palette-item` - Draggable palette entry
- `pd-prop-input` - Property editor input field
- `pd-canvas-popup` - A popup container on canvas
- `pd-popup-header` - Popup title bar on canvas

### Key Data Attributes
- `data-node-id` - Stable node identifier on canvas items
- `data-type` - Control type on palette items
- `data-direction` - "horizontal" or "vertical" on `.pd-container-content`
- `data-container-id` - Node ID of the owning container on `.pd-container-content`
- `data-attr` - Attribute key name on property input fields

## Code Style Rules
- Never put the statement part of `if` on the same line as the condition
- Don't use parentheses when not required
- Opening braces/parens never on a new line
- Use `let` and `const`, not `var`
- IIFE wrapper pattern for screen JS files
- Standard `for` loops preferred over `.forEach()`

## Development Notes
- The designer's route (`/` in `routes.js`) has no `tag`, causing full-body replacement instead of loading into a container div
- All event handlers use `e.stopPropagation()` to prevent bubbling through nested containers
- The `expandNodeToHtml()` function generates canvas preview HTML for each node type
- Delete key works for the selected item (when not focused on an input)
- **All DOM access in PageDesigner.js goes through `DOMUtils.js`** — including `getRect()`, `contains()`, and `downloadFile()`. If a function is missing, add it to DOMUtils in Kiss and upgrade `libs/Kiss.jar`, rather than using direct DOM access.

---
*Last Updated: 2026-12-30*

