/*
 * Page Designer - Visual HTML Designer for KISS Framework
 *
 * MODEL FORMAT:
 *   Ordered array of nodes.  Each node:
 *     { nodeId: string, type: string, attrs: { ... }, children?: [...] }
 *
 *   Supported types (all KISS custom control attributes exposed):
 *     numeric-input : attrs { id, style, min, max, decimal-places, dollar-sign,
 *                             show-zero, required, money, no-comma, left-justify }
 *     text-input    : attrs { id, style, minlength, maxlength, upcase, fixcap,
 *                             password, required }
 *     text-label    : attrs { id, style, text, for }
 *     push-button   : attrs { id, style, label }
 *     date-input    : attrs { id, style, min, max, required, no-placeholder }
 *     time-input    : attrs { id, style, min, max, required, zero-fill, no-placeholder }
 *     drop-down     : attrs { id, style, required, default-option }
 *     checkbox      : attrs { id, style }
 *     radio-button  : attrs { id, style, group, value, button-style, label-style,
 *                             align-horizontal, align-vertical, checked, required }
 *     list-box      : attrs { id, style, size, multiple, required, default-option }
 *     file-upload   : attrs { id, style, accept, required, custom }
 *     horizontal    : attrs { id, style }   children: [...]
 *     vertical      : attrs { id, style }   children: [...]
 *     popup         : attrs { id, width, height, title, title-id }   children: [...]
 *
 *   Containers hold child controls and can be nested.
 *   Horizontal arranges children side-by-side; vertical stacks them.
 *   Popup wraps children in <popup>/<popup-title>/<popup-body> on save.
 *
 * SAVE FORMAT (KISS-compatible HTML):
 *   Controls serialize to their KISS custom tags with all non-empty attributes.
 *   Boolean attributes (password, required, etc.) serialize as valueless attributes.
 *   text-label and push-button store display text as element content.
 *   Containers serialize to <div> with flex styling.
 *   Popups serialize to <popup> with <popup-title> and <popup-body> children.
 */

/* global $$, Utils, DOMUtils */

'use strict';

(function () {

    // ================================================================
    // Model
    // ================================================================

    let nodes = [];
    let selectedNodeId = null;
    let nextIdCounter = 1;
    let currentView = null;   // null = screen view, or a popup nodeId

    function generateNodeId() {
        return 'n_' + nextIdCounter++;
    }

    // Boolean attribute names (serialized as valueless attrs, shown as true/false in properties)
    const BOOLEAN_ATTRS = [
        'password', 'required', 'upcase', 'fixcap', 'dollar-sign', 'show-zero',
        'money', 'no-comma', 'left-justify', 'no-placeholder', 'zero-fill',
        'multiple', 'custom', 'checked', 'align-horizontal', 'align-vertical'
    ];

    function isBooleanAttr(attrName) {
        return BOOLEAN_ATTRS.indexOf(attrName) !== -1;
    }

    function defaultAttrs(type) {
        switch (type) {
            case 'numeric-input':
                return {
                    id: '', style: '',
                    min: '', max: '', 'decimal-places': '', 'dollar-sign': '',
                    'show-zero': '', required: '', money: '', 'no-comma': '',
                    'left-justify': ''
                };
            case 'text-input':
                return {
                    id: '', style: '',
                    minlength: '', maxlength: '', upcase: '', fixcap: '',
                    password: '', required: ''
                };
            case 'text-label':
                return { id: '', style: '', text: 'Label', 'for': '' };
            case 'push-button':
                return { id: '', style: '', label: 'Button' };
            case 'date-input':
                return {
                    id: '', style: '',
                    min: '', max: '', required: '', 'no-placeholder': ''
                };
            case 'time-input':
                return {
                    id: '', style: '',
                    min: '', max: '', required: '', 'zero-fill': '',
                    'no-placeholder': ''
                };
            case 'drop-down':
                return { id: '', style: '', required: '', 'default-option': '' };
            case 'checkbox':
                return { id: '', style: '' };
            case 'radio-button':
                return {
                    id: '', style: '',
                    group: '', value: '', 'button-style': '', 'label-style': '',
                    'align-horizontal': '', 'align-vertical': '', checked: '',
                    required: ''
                };
            case 'list-box':
                return {
                    id: '', style: '',
                    size: '', multiple: '', required: '', 'default-option': ''
                };
            case 'file-upload':
                return { id: '', style: '', accept: '', required: '', custom: '' };
            case 'grid':
                return { id: '', style: 'width: 100%; height: 200px;' };
            case 'horizontal':
                return { id: '', style: '' };
            case 'vertical':
                return { id: '', style: '' };
            case 'popup':
                return { id: '', width: '500px', height: '300px', title: 'Popup Title', 'title-id': '' };
            default:
                return { id: '', style: '' };
        }
    }

    function typeLabel(type) {
        switch (type) {
            case 'numeric-input':
                return 'Numeric Input';
            case 'text-input':
                return 'Text Input';
            case 'text-label':
                return 'Label';
            case 'push-button':
                return 'Button';
            case 'date-input':
                return 'Date Input';
            case 'time-input':
                return 'Time Input';
            case 'drop-down':
                return 'Drop Down';
            case 'checkbox':
                return 'Checkbox';
            case 'radio-button':
                return 'Radio Button';
            case 'list-box':
                return 'List Box';
            case 'file-upload':
                return 'File Upload';
            case 'grid':
                return 'Grid';
            case 'horizontal':
                return 'Horizontal';
            case 'vertical':
                return 'Vertical';
            case 'popup':
                return 'Popup';
            default:
                return type;
        }
    }

    function isContainer(type) {
        return type === 'horizontal' || type === 'vertical' || type === 'popup';
    }

    function createNode(type) {
        let node = { nodeId: generateNodeId(), type: type, attrs: defaultAttrs(type) };
        if (isContainer(type))
            node.children = [];
        return node;
    }

    // Recursively search for a node at any depth.
    // Returns { node, parentArray, index } or null.
    function findNodeLocation(nodeId, searchArray) {
        let arr = searchArray || nodes;
        for (let i = 0; i < arr.length; i++) {
            if (arr[i].nodeId === nodeId)
                return { node: arr[i], parentArray: arr, index: i };
            if (arr[i].children) {
                let result = findNodeLocation(nodeId, arr[i].children);
                if (result)
                    return result;
            }
        }
        return null;
    }

    function findNode(nodeId) {
        let loc = findNodeLocation(nodeId);
        return loc ? loc.node : null;
    }

    // Returns true if nodeId is inside the subtree of ancestorId.
    function isDescendantOf(nodeId, ancestorId) {
        let ancestor = findNode(ancestorId);
        if (!ancestor || !ancestor.children)
            return false;
        for (let i = 0; i < ancestor.children.length; i++) {
            if (ancestor.children[i].nodeId === nodeId)
                return true;
            if (isDescendantOf(nodeId, ancestor.children[i].nodeId))
                return true;
        }
        return false;
    }

    function findTopIndex(nodeId) {
        let arr = getTopLevelArray();
        for (let i = 0; i < arr.length; i++) {
            if (arr[i].nodeId === nodeId)
                return i;
        }
        return -1;
    }

    // Returns the array to treat as "top level" based on current view.
    // Screen view: nodes.  Popup view: the popup's children.
    function getTopLevelArray() {
        if (!currentView)
            return nodes;
        let popup = findNode(currentView);
        if (popup && popup.children)
            return popup.children;
        return nodes;
    }

    // If currentView points to a deleted popup, reset to screen view.
    function validateCurrentView() {
        if (!currentView)
            return;
        let popup = findNode(currentView);
        if (!popup || popup.type !== 'popup')
            currentView = null;
    }

    // Rebuild the view selector options from current popup nodes.
    function updateViewSelector() {
        let sel = DOMUtils.getElement('pd-view-select');
        if (!sel)
            return;
        DOMUtils.html(sel, '<option value="">Screen</option>');
        for (let i = 0; i < nodes.length; i++) {
            if (nodes[i].type === 'popup') {
                let label = nodes[i].attrs.title || nodes[i].attrs.id || 'Popup';
                let opt = DOMUtils.create('option');
                DOMUtils.val(opt, nodes[i].nodeId);
                DOMUtils.text(opt, label);
                DOMUtils.appendChild(sel, opt);
            }
        }
        if (currentView) {
            DOMUtils.val(sel, currentView);
            if (DOMUtils.val(sel) !== currentView)
                currentView = null;
        } else {
            DOMUtils.val(sel, '');
        }
    }

    // ================================================================
    // Undo / Redo
    // ================================================================

    let undoStack = [];
    let redoStack = [];
    const MAX_UNDO = 50;

    function takeSnapshot() {
        return JSON.stringify({ nodes: nodes, nextIdCounter: nextIdCounter });
    }

    function restoreSnapshot(json) {
        let data = JSON.parse(json);
        nodes = data.nodes;
        nextIdCounter = data.nextIdCounter;
    }

    function pushUndo() {
        undoStack.push(takeSnapshot());
        if (undoStack.length > MAX_UNDO)
            undoStack.shift();
        redoStack = [];
        updateUndoRedoState();
    }

    function undo() {
        if (undoStack.length === 0)
            return;
        redoStack.push(takeSnapshot());
        restoreSnapshot(undoStack.pop());
        validateCurrentView();
        selectedNodeId = null;
        render();
        updateUndoRedoState();
    }

    function redo() {
        if (redoStack.length === 0)
            return;
        undoStack.push(takeSnapshot());
        restoreSnapshot(redoStack.pop());
        validateCurrentView();
        selectedNodeId = null;
        render();
        updateUndoRedoState();
    }

    function updateUndoRedoState() {
        if (undoStack.length === 0)
            $$('pd-undo').disable();
        else
            $$('pd-undo').enable();

        if (redoStack.length === 0)
            $$('pd-redo').disable();
        else
            $$('pd-redo').enable();
    }

    // ================================================================
    // HTML helpers
    // ================================================================

    function escAttr(val) {
        if (!val)
            return '';
        return String(val)
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function escHtml(val) {
        if (!val)
            return '';
        return String(val)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    // ================================================================
    // Serialize model -> design HTML  (recursive)
    // ================================================================

    // Build attribute string for serialization.
    // Skips id, style, and content attrs (text, label) which are handled separately.
    // Boolean attrs emit as valueless; value attrs emit as key="value".
    function buildAttrString(node, skipKeys) {
        let result = '';
        let keys = Object.keys(node.attrs);
        for (let i = 0; i < keys.length; i++) {
            let key = keys[i];
            if (skipKeys.indexOf(key) !== -1)
                continue;
            let val = node.attrs[key];
            if (!val)
                continue;
            if (isBooleanAttr(key))
                result += ' ' + key;
            else
                result += ' ' + key + '="' + escAttr(val) + '"';
        }
        return result;
    }

    function serializeNode(node) {
        let id = node.attrs.id ? ' id="' + escAttr(node.attrs.id) + '"' : '';
        let userStyle = node.attrs.style || '';

        switch (node.type) {
            case 'text-label': {
                let style = userStyle ? ' style="' + escAttr(userStyle) + '"' : '';
                let extra = buildAttrString(node, ['id', 'style', 'text']);
                let text = node.attrs.text || '';
                return '<text-label' + id + style + extra + '>' + escHtml(text) + '</text-label>';
            }
            case 'push-button': {
                let style = userStyle ? ' style="' + escAttr(userStyle) + '"' : '';
                let extra = buildAttrString(node, ['id', 'style', 'label']);
                let label = node.attrs.label || '';
                return '<push-button' + id + style + extra + '>' + escHtml(label) + '</push-button>';
            }
            case 'grid': {
                let style = userStyle ? ' style="' + escAttr(userStyle) + '"' : '';
                return '<div' + id + style + '></div>';
            }
            case 'horizontal': {
                let base = 'display:flex; flex-direction:row; align-items:center; gap:8px;';
                if (userStyle)
                    base += ' ' + userStyle;
                let style = ' style="' + escAttr(base) + '"';
                let inner = '';
                if (node.children && node.children.length > 0) {
                    let childHtml = node.children.map(serializeNode).join('\n    ');
                    inner = '\n    ' + childHtml + '\n';
                }
                return '<div' + id + style + '>' + inner + '</div>';
            }
            case 'vertical': {
                let base = 'display:flex; flex-direction:column; align-items:flex-start; gap:8px;';
                if (userStyle)
                    base += ' ' + userStyle;
                let style = ' style="' + escAttr(base) + '"';
                let inner = '';
                if (node.children && node.children.length > 0) {
                    let childHtml = node.children.map(serializeNode).join('\n    ');
                    inner = '\n    ' + childHtml + '\n';
                }
                return '<div' + id + style + '>' + inner + '</div>';
            }
            case 'popup': {
                let widthAttr = node.attrs.width ? ' width="' + escAttr(node.attrs.width) + '"' : '';
                let heightAttr = node.attrs.height ? ' height="' + escAttr(node.attrs.height) + '"' : '';
                let titleIdAttr = node.attrs['title-id'] ? ' id="' + escAttr(node.attrs['title-id']) + '"' : '';
                let titleText = escHtml(node.attrs.title || '');
                let bodyInner = '';
                if (node.children && node.children.length > 0) {
                    let childHtml = node.children.map(serializeNode).join('\n        ');
                    bodyInner = '\n        ' + childHtml + '\n    ';
                }
                return '<popup' + id + widthAttr + heightAttr + '>\n'
                    + '    <popup-title' + titleIdAttr + '>' + titleText + '</popup-title>\n'
                    + '    <popup-body>' + bodyInner + '</popup-body>\n'
                    + '</popup>';
            }
            default: {
                // All other KISS controls: <tag-name id style extra-attrs></tag-name>
                let style = userStyle ? ' style="' + escAttr(userStyle) + '"' : '';
                let extra = buildAttrString(node, ['id', 'style']);
                return '<' + node.type + id + style + extra + '></' + node.type + '>';
            }
        }
    }

    function serializeDesignHtml() {
        return nodes.map(serializeNode).join('\n');
    }

    // ================================================================
    // Expand node -> standard HTML  (for preview, recursive)
    // ================================================================

    function expandNodeToHtml(node) {
        let dnid = ' data-node-id="' + escAttr(node.nodeId) + '"';
        let id = node.attrs.id ? ' id="' + escAttr(node.attrs.id) + '"' : '';
        let userStyle = node.attrs.style || '';

        switch (node.type) {
            case 'numeric-input': {
                let style = userStyle ? ' style="' + escAttr(userStyle) + '"' : '';
                let min = node.attrs.min ? ' min="' + escAttr(node.attrs.min) + '"' : '';
                let max = node.attrs.max ? ' max="' + escAttr(node.attrs.max) + '"' : '';
                return '<input type="number"' + dnid + id + style + min + max + '>';
            }
            case 'text-input': {
                let style = userStyle ? ' style="' + escAttr(userStyle) + '"' : '';
                let inputType = node.attrs.password ? 'password' : 'text';
                return '<input type="' + inputType + '"' + dnid + id + style + '>';
            }
            case 'push-button': {
                let style = userStyle ? ' style="' + escAttr(userStyle) + '"' : '';
                let label = node.attrs.label || 'Button';
                return '<button' + dnid + id + style + '>' + escHtml(label) + '</button>';
            }
            case 'text-label': {
                let style = userStyle ? ' style="' + escAttr(userStyle) + '"' : '';
                let text = node.attrs.text || 'Label';
                return '<span' + dnid + id + style + '>' + escHtml(text) + '</span>';
            }
            case 'date-input': {
                let style = userStyle ? ' style="' + escAttr(userStyle) + '"' : '';
                return '<input type="text" placeholder="mm/dd/yyyy"' + dnid + id + style + '>';
            }
            case 'time-input': {
                let style = userStyle ? ' style="' + escAttr(userStyle) + '"' : '';
                return '<input type="text" placeholder="hh:mm"' + dnid + id + style + '>';
            }
            case 'drop-down': {
                let style = userStyle ? ' style="' + escAttr(userStyle) + '"' : '';
                let defOpt = node.attrs['default-option'] || '(select)';
                return '<select' + dnid + id + style + '><option>' + escHtml(defOpt) + '</option></select>';
            }
            case 'checkbox': {
                let style = userStyle ? ' style="' + escAttr(userStyle) + '"' : '';
                return '<input type="checkbox"' + dnid + id + style + '>';
            }
            case 'radio-button': {
                let style = userStyle ? ' style="' + escAttr(userStyle) + '"' : '';
                let name = node.attrs.group ? ' name="' + escAttr(node.attrs.group) + '"' : '';
                return '<input type="radio"' + dnid + id + name + style + '>';
            }
            case 'list-box': {
                let sz = node.attrs.size || '3';
                let style = userStyle ? ' style="' + escAttr(userStyle) + '"' : '';
                return '<select size="' + escAttr(sz) + '"' + dnid + id + style + '><option>(empty)</option></select>';
            }
            case 'file-upload': {
                let style = userStyle ? ' style="' + escAttr(userStyle) + '"' : '';
                let accept = node.attrs.accept ? ' accept="' + escAttr(node.attrs.accept) + '"' : '';
                return '<input type="file"' + dnid + id + style + accept + '>';
            }
            case 'grid': {
                let base = 'background:#e8e8e8; border:1px dashed #999; display:flex; align-items:center; justify-content:center; color:#666; font-size:12px;';
                if (userStyle)
                    base += ' ' + userStyle;
                let style = ' style="' + escAttr(base) + '"';
                return '<div' + dnid + id + style + '>Grid</div>';
            }
            case 'horizontal': {
                let base = 'display:flex; flex-direction:row; align-items:center; gap:8px;';
                if (userStyle)
                    base += ' ' + userStyle;
                let style = ' style="' + escAttr(base) + '"';
                let inner = '';
                if (node.children) {
                    for (let i = 0; i < node.children.length; i++)
                        inner += expandNodeToHtml(node.children[i]);
                }
                return '<div' + dnid + id + style + '>' + inner + '</div>';
            }
            case 'vertical': {
                let base = 'display:flex; flex-direction:column; align-items:flex-start; gap:8px;';
                if (userStyle)
                    base += ' ' + userStyle;
                let style = ' style="' + escAttr(base) + '"';
                let inner = '';
                if (node.children) {
                    for (let i = 0; i < node.children.length; i++)
                        inner += expandNodeToHtml(node.children[i]);
                }
                return '<div' + dnid + id + style + '>' + inner + '</div>';
            }
            default:
                return '<div' + dnid + '>Unknown: ' + escHtml(node.type) + '</div>';
        }
    }

    // ================================================================
    // Render
    // ================================================================

    function render() {
        renderCanvas();
        renderProperties();
    }

    function renderLeafItem(node) {
        let selected = node.nodeId === selectedNodeId ? ' pd-selected' : '';
        let preview = expandNodeToHtml(node);
        return '<div class="pd-canvas-item' + selected + '"'
            + ' data-node-id="' + escAttr(node.nodeId) + '"'
            + ' draggable="true">'
            + preview
            + '<span class="pd-delete-btn" data-node-id="' + escAttr(node.nodeId) + '" title="Delete">&#10005;</span>'
            + '</div>';
    }

    function renderContainerItem(node) {
        let selected = node.nodeId === selectedNodeId ? ' pd-selected' : '';
        let direction = node.type === 'horizontal' ? 'horizontal' : 'vertical';
        let userStyle = node.attrs.style ? ' style="' + escAttr(node.attrs.style) + '"' : '';
        let childrenHtml = '';

        if (node.children && node.children.length > 0) {
            for (let j = 0; j < node.children.length; j++) {
                let child = node.children[j];
                if (child.type === 'popup') {
                    childrenHtml += renderPopupItem(child);
                } else if (isContainer(child.type)) {
                    childrenHtml += renderContainerItem(child);
                } else {
                    let cSel = child.nodeId === selectedNodeId ? ' pd-selected' : '';
                    let cPreview = expandNodeToHtml(child);
                    childrenHtml += '<div class="pd-canvas-item pd-container-child' + cSel + '"'
                        + ' data-node-id="' + escAttr(child.nodeId) + '"'
                        + ' draggable="true">'
                        + cPreview
                        + '<span class="pd-delete-btn" data-node-id="' + escAttr(child.nodeId) + '" title="Delete">&#10005;</span>'
                        + '</div>';
                }
            }
        } else {
            childrenHtml = '<span class="pd-container-empty">Drop controls here</span>';
        }

        return '<div class="pd-canvas-item pd-canvas-container' + selected + '"'
            + ' data-node-id="' + escAttr(node.nodeId) + '"'
            + ' draggable="true">'
            + '<div class="pd-container-content" data-direction="' + direction + '"'
            + ' data-container-id="' + escAttr(node.nodeId) + '"' + userStyle + '>'
            + childrenHtml
            + '</div>'
            + '<span class="pd-delete-btn" data-node-id="' + escAttr(node.nodeId) + '" title="Delete">&#10005;</span>'
            + '</div>';
    }

    function renderPopupItem(node) {
        let selected = node.nodeId === selectedNodeId ? ' pd-selected' : '';
        let titleText = escHtml(node.attrs.title || 'Popup');
        let childrenHtml = '';

        if (node.children && node.children.length > 0) {
            for (let j = 0; j < node.children.length; j++) {
                let child = node.children[j];
                if (child.type === 'popup') {
                    childrenHtml += renderPopupItem(child);
                } else if (isContainer(child.type)) {
                    childrenHtml += renderContainerItem(child);
                } else {
                    let cSel = child.nodeId === selectedNodeId ? ' pd-selected' : '';
                    let cPreview = expandNodeToHtml(child);
                    childrenHtml += '<div class="pd-canvas-item pd-container-child' + cSel + '"'
                        + ' data-node-id="' + escAttr(child.nodeId) + '"'
                        + ' draggable="true">'
                        + cPreview
                        + '<span class="pd-delete-btn" data-node-id="' + escAttr(child.nodeId) + '" title="Delete">&#10005;</span>'
                        + '</div>';
                }
            }
        } else {
            childrenHtml = '<span class="pd-container-empty">Drop controls here</span>';
        }

        let sizeStyle = '';
        if (node.attrs.width)
            sizeStyle += 'width:' + escAttr(node.attrs.width) + ';';
        if (node.attrs.height)
            sizeStyle += 'height:' + escAttr(node.attrs.height) + ';';
        let styleAttr = sizeStyle ? ' style="' + sizeStyle + '"' : '';

        return '<div class="pd-canvas-item pd-canvas-container pd-canvas-popup' + selected + '"'
            + ' data-node-id="' + escAttr(node.nodeId) + '"'
            + styleAttr
            + ' draggable="true">'
            + '<div class="pd-popup-header">' + titleText + '</div>'
            + '<div class="pd-container-content" data-direction="vertical"'
            + ' data-container-id="' + escAttr(node.nodeId) + '">'
            + childrenHtml
            + '</div>'
            + '<span class="pd-delete-btn" data-node-id="' + escAttr(node.nodeId) + '" title="Delete">&#10005;</span>'
            + '</div>';
    }

    function renderCanvas() {
        let canvasEl = DOMUtils.getElement('pd-canvas-content');
        if (!canvasEl)
            return;

        updateViewSelector();

        // Popup view: render the popup's children
        if (currentView) {
            let popup = findNode(currentView);
            if (!popup || !popup.children) {
                currentView = null;
                renderCanvas();
                return;
            }
            if (popup.children.length === 0) {
                DOMUtils.html(canvasEl, '<div class="pd-empty-msg">Drag controls into this popup.</div>');
                return;
            }
            let html = '';
            for (let i = 0; i < popup.children.length; i++) {
                let child = popup.children[i];
                if (isContainer(child.type))
                    html += renderContainerItem(child);
                else
                    html += renderLeafItem(child);
            }
            DOMUtils.html(canvasEl, html);
            attachCanvasHandlers(canvasEl);
            return;
        }

        // Screen view: skip popup nodes
        let visibleNodes = [];
        for (let i = 0; i < nodes.length; i++) {
            if (nodes[i].type !== 'popup')
                visibleNodes.push(nodes[i]);
        }

        if (visibleNodes.length === 0) {
            DOMUtils.html(canvasEl, '<div class="pd-empty-msg">Drag components from the palette to add them here.</div>');
            return;
        }

        let html = '';
        for (let i = 0; i < visibleNodes.length; i++) {
            if (isContainer(visibleNodes[i].type))
                html += renderContainerItem(visibleNodes[i]);
            else
                html += renderLeafItem(visibleNodes[i]);
        }
        DOMUtils.html(canvasEl, html);

        attachCanvasHandlers(canvasEl);
    }

    // ================================================================
    // Event attachment
    // ================================================================

    function attachCanvasHandlers(canvasEl) {
        // Click + dragstart + dragend on ALL items (top-level and container children)
        let allItems = DOMUtils.findAll(canvasEl, '.pd-canvas-item');
        for (let i = 0; i < allItems.length; i++) {
            DOMUtils.on(allItems[i], 'click', onItemClick);
            DOMUtils.on(allItems[i], 'dragstart', onAnyDragStart);
            DOMUtils.on(allItems[i], 'dragend', onAnyDragEnd);
        }

        // Top-level items: vertical drop handling
        let topChildren = DOMUtils.children(canvasEl);
        for (let i = 0; i < topChildren.length; i++) {
            let el = topChildren[i];
            if (DOMUtils.hasClass(el, 'pd-canvas-item')) {
                DOMUtils.on(el, 'dragover', onTopItemDragOver);
                DOMUtils.on(el, 'dragleave', onTopItemDragLeave);
                DOMUtils.on(el, 'drop', onTopItemDrop);
            }
        }

        // Container children: direction-aware drop handling
        let containerChildren = DOMUtils.findAll(canvasEl, '.pd-container-child');
        for (let i = 0; i < containerChildren.length; i++) {
            DOMUtils.on(containerChildren[i], 'dragover', onContainerChildDragOver);
            DOMUtils.on(containerChildren[i], 'dragleave', onContainerChildDragLeave);
            DOMUtils.on(containerChildren[i], 'drop', onContainerChildDrop);
        }

        // Container content areas: drop zone for adding children
        let containerContents = DOMUtils.findAll(canvasEl, '.pd-container-content');
        for (let i = 0; i < containerContents.length; i++) {
            DOMUtils.on(containerContents[i], 'dragover', onContainerContentDragOver);
            DOMUtils.on(containerContents[i], 'dragleave', onContainerContentDragLeave);
            DOMUtils.on(containerContents[i], 'drop', onContainerContentDrop);
        }

        // Delete buttons
        let deleteBtns = DOMUtils.findAll(canvasEl, '.pd-delete-btn');
        for (let i = 0; i < deleteBtns.length; i++)
            DOMUtils.on(deleteBtns[i], 'click', onDeleteClick);
    }

    // ================================================================
    // Shared handlers: click, delete, dragstart, dragend
    // ================================================================

    function onItemClick(e) {
        e.stopPropagation();
        if (DOMUtils.hasClass(e.target, 'pd-delete-btn'))
            return;
        selectedNodeId = DOMUtils.attr(this, 'data-node-id');
        render();
    }

    function onDeleteClick(e) {
        e.stopPropagation();
        let nid = DOMUtils.attr(this, 'data-node-id');
        pushUndo();
        let loc = findNodeLocation(nid);
        if (loc)
            loc.parentArray.splice(loc.index, 1);
        if (selectedNodeId === nid)
            selectedNodeId = null;
        render();
    }

    let dragSourceNodeId = null;

    function onAnyDragStart(e) {
        e.stopPropagation();
        dragSourceNodeId = DOMUtils.attr(this, 'data-node-id');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', 'canvas-reorder');
        DOMUtils.addClass(this, 'pd-dragging');
    }

    function onAnyDragEnd() {
        DOMUtils.removeClass(this, 'pd-dragging');
        dragSourceNodeId = null;
        clearAllDropIndicators();
    }

    function clearAllDropIndicators() {
        let items = DOMUtils.queryAll('.pd-canvas-item');
        for (let i = 0; i < items.length; i++) {
            DOMUtils.removeClass(items[i], 'pd-drop-above');
            DOMUtils.removeClass(items[i], 'pd-drop-below');
            DOMUtils.removeClass(items[i], 'pd-drop-left');
            DOMUtils.removeClass(items[i], 'pd-drop-right');
        }
        let ccs = DOMUtils.queryAll('.pd-container-content');
        for (let i = 0; i < ccs.length; i++)
            DOMUtils.removeClass(ccs[i], 'pd-drag-over');
    }

    // ================================================================
    // Top-level items: vertical drag/drop
    // ================================================================

    function onTopItemDragOver(e) {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'move';

        let rect = DOMUtils.getRect(this);
        let midY = rect.top + rect.height / 2;
        DOMUtils.removeClass(this, 'pd-drop-above');
        DOMUtils.removeClass(this, 'pd-drop-below');
        if (e.clientY < midY)
            DOMUtils.addClass(this, 'pd-drop-above');
        else
            DOMUtils.addClass(this, 'pd-drop-below');
    }

    function onTopItemDragLeave(e) {
        if (e.relatedTarget && DOMUtils.contains(this, e.relatedTarget))
            return;
        DOMUtils.removeClass(this, 'pd-drop-above');
        DOMUtils.removeClass(this, 'pd-drop-below');
    }

    function onTopItemDrop(e) {
        e.preventDefault();
        e.stopPropagation();
        DOMUtils.removeClass(this, 'pd-drop-above');
        DOMUtils.removeClass(this, 'pd-drop-below');

        let transferData = e.dataTransfer.getData('text/plain');
        let targetNid = DOMUtils.attr(this, 'data-node-id');
        let rect = DOMUtils.getRect(this);
        let above = e.clientY < rect.top + rect.height / 2;

        // Palette drop at top level
        if (transferData.indexOf('palette:') === 0) {
            let type = transferData.substring(8);
            if (type === 'popup' && currentView)
                return;
            let arr = getTopLevelArray();
            let targetIdx = findTopIndex(targetNid);
            if (targetIdx === -1)
                return;
            let insertIdx = above ? targetIdx : targetIdx + 1;
            pushUndo();
            let newNode = createNode(type);
            arr.splice(insertIdx, 0, newNode);
            selectedNodeId = newNode.nodeId;
            if (type === 'popup')
                currentView = newNode.nodeId;
            render();
            return;
        }

        // Reorder: move any item to top level at this position
        if (transferData === 'canvas-reorder' && dragSourceNodeId) {
            if (dragSourceNodeId === targetNid)
                return;
            let srcLoc = findNodeLocation(dragSourceNodeId);
            if (!srcLoc)
                return;
            pushUndo();
            let arr = getTopLevelArray();
            let srcNode = srcLoc.node;
            srcLoc.parentArray.splice(srcLoc.index, 1);
            // Re-find target after source removal
            let freshIdx = findTopIndex(targetNid);
            if (freshIdx === -1) {
                arr.push(srcNode);
            } else {
                let insertIdx = above ? freshIdx : freshIdx + 1;
                arr.splice(insertIdx, 0, srcNode);
            }
            render();
        }
    }

    // ================================================================
    // Container children: direction-aware drag/drop
    // ================================================================

    function onContainerChildDragOver(e) {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'move';

        let direction = DOMUtils.attr(DOMUtils.parent(this), 'data-direction');
        let rect = DOMUtils.getRect(this);

        DOMUtils.removeClass(this, 'pd-drop-left');
        DOMUtils.removeClass(this, 'pd-drop-right');
        DOMUtils.removeClass(this, 'pd-drop-above');
        DOMUtils.removeClass(this, 'pd-drop-below');

        if (direction === 'horizontal') {
            let midX = rect.left + rect.width / 2;
            if (e.clientX < midX)
                DOMUtils.addClass(this, 'pd-drop-left');
            else
                DOMUtils.addClass(this, 'pd-drop-right');
        } else {
            let midY = rect.top + rect.height / 2;
            if (e.clientY < midY)
                DOMUtils.addClass(this, 'pd-drop-above');
            else
                DOMUtils.addClass(this, 'pd-drop-below');
        }
    }

    function onContainerChildDragLeave(e) {
        if (e.relatedTarget && DOMUtils.contains(this, e.relatedTarget))
            return;
        DOMUtils.removeClass(this, 'pd-drop-left');
        DOMUtils.removeClass(this, 'pd-drop-right');
        DOMUtils.removeClass(this, 'pd-drop-above');
        DOMUtils.removeClass(this, 'pd-drop-below');
    }

    function onContainerChildDrop(e) {
        e.preventDefault();
        e.stopPropagation();
        DOMUtils.removeClass(this, 'pd-drop-left');
        DOMUtils.removeClass(this, 'pd-drop-right');
        DOMUtils.removeClass(this, 'pd-drop-above');
        DOMUtils.removeClass(this, 'pd-drop-below');

        let transferData = e.dataTransfer.getData('text/plain');
        let targetNid = DOMUtils.attr(this, 'data-node-id');
        let direction = DOMUtils.attr(DOMUtils.parent(this), 'data-direction');
        let rect = DOMUtils.getRect(this);
        let before;

        if (direction === 'horizontal')
            before = e.clientX < rect.left + rect.width / 2;
        else
            before = e.clientY < rect.top + rect.height / 2;

        let targetLoc = findNodeLocation(targetNid);
        if (!targetLoc)
            return;

        // Palette drop into container at a specific position
        if (transferData.indexOf('palette:') === 0) {
            let type = transferData.substring(8);
            if (type === 'popup')
                return;
            let insertIdx = before ? targetLoc.index : targetLoc.index + 1;
            pushUndo();
            let newNode = createNode(type);
            targetLoc.parentArray.splice(insertIdx, 0, newNode);
            selectedNodeId = newNode.nodeId;
            render();
            return;
        }

        // Reorder: move item to this position in the container
        if (transferData === 'canvas-reorder' && dragSourceNodeId) {
            if (dragSourceNodeId === targetNid)
                return;
            // Prevent dropping a popup into a container
            let srcNode = findNode(dragSourceNodeId);
            if (srcNode && srcNode.type === 'popup')
                return;
            // Prevent dropping a container into itself or its descendants
            if (isDescendantOf(targetNid, dragSourceNodeId))
                return;
            let srcLoc = findNodeLocation(dragSourceNodeId);
            if (!srcLoc)
                return;
            pushUndo();
            srcLoc.parentArray.splice(srcLoc.index, 1);
            // Re-find target after removal
            let freshLoc = findNodeLocation(targetNid);
            if (!freshLoc) {
                targetLoc.parentArray.push(srcNode);
            } else {
                let insertIdx = before ? freshLoc.index : freshLoc.index + 1;
                freshLoc.parentArray.splice(insertIdx, 0, srcNode);
            }
            render();
        }
    }

    // ================================================================
    // Container content area: drop zone (empty space / between children)
    // ================================================================

    function onContainerContentDragOver(e) {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'copy';
        DOMUtils.addClass(this, 'pd-drag-over');
    }

    function onContainerContentDragLeave(e) {
        if (e.relatedTarget && DOMUtils.contains(this, e.relatedTarget))
            return;
        DOMUtils.removeClass(this, 'pd-drag-over');
    }

    function onContainerContentDrop(e) {
        DOMUtils.removeClass(this, 'pd-drag-over');

        // If the actual target is a container child, let its handler deal with it
        if (DOMUtils.closest(e.target, '.pd-container-child'))
            return;

        e.preventDefault();
        e.stopPropagation();

        let transferData = e.dataTransfer.getData('text/plain');
        let containerId = DOMUtils.attr(this, 'data-container-id');
        let containerNode = findNode(containerId);
        if (!containerNode || !containerNode.children)
            return;

        // Palette drop into container
        if (transferData.indexOf('palette:') === 0) {
            let type = transferData.substring(8);
            if (type === 'popup')
                return;
            pushUndo();
            let newNode = createNode(type);
            containerNode.children.push(newNode);
            selectedNodeId = newNode.nodeId;
            render();
            return;
        }

        // Move an existing item into this container
        if (transferData === 'canvas-reorder' && dragSourceNodeId) {
            // Prevent dropping a popup into a container
            let srcNode = findNode(dragSourceNodeId);
            if (srcNode && srcNode.type === 'popup')
                return;
            // Prevent dropping a container into itself or its descendants
            if (dragSourceNodeId === containerId || isDescendantOf(containerId, dragSourceNodeId))
                return;
            let srcLoc = findNodeLocation(dragSourceNodeId);
            if (!srcLoc)
                return;
            pushUndo();
            srcLoc.parentArray.splice(srcLoc.index, 1);
            containerNode.children.push(srcNode);
            render();
        }
    }

    // ================================================================
    // Canvas background drop zone
    // ================================================================

    function setupCanvasDrop() {
        let canvas = DOMUtils.getElement('pd-canvas-content');

        DOMUtils.on(canvas, 'dragover', function (e) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            DOMUtils.addClass(canvas, 'pd-drag-over');
        });

        DOMUtils.on(canvas, 'dragleave', function (e) {
            if (e.relatedTarget && DOMUtils.contains(canvas, e.relatedTarget))
                return;
            DOMUtils.removeClass(canvas, 'pd-drag-over');
        });

        DOMUtils.on(canvas, 'drop', function (e) {
            DOMUtils.removeClass(canvas, 'pd-drag-over');

            // Let child handlers take priority
            if (DOMUtils.closest(e.target, '.pd-canvas-item'))
                return;
            if (DOMUtils.closest(e.target, '.pd-container-content'))
                return;

            e.preventDefault();
            let transferData = e.dataTransfer.getData('text/plain');

            if (transferData.indexOf('palette:') === 0) {
                let type = transferData.substring(8);
                if (type === 'popup' && currentView)
                    return;
                pushUndo();
                let arr = getTopLevelArray();
                let newNode = createNode(type);
                arr.push(newNode);
                selectedNodeId = newNode.nodeId;
                if (type === 'popup')
                    currentView = newNode.nodeId;
                render();
            } else if (transferData === 'canvas-reorder' && dragSourceNodeId) {
                let srcLoc = findNodeLocation(dragSourceNodeId);
                if (srcLoc) {
                    pushUndo();
                    let arr = getTopLevelArray();
                    let srcNode = srcLoc.node;
                    srcLoc.parentArray.splice(srcLoc.index, 1);
                    arr.push(srcNode);
                    render();
                }
            }
        });
    }

    // ================================================================
    // Palette drag
    // ================================================================

    function setupPalette() {
        let items = DOMUtils.queryAll('.pd-palette-item');
        for (let i = 0; i < items.length; i++) {
            DOMUtils.on(items[i], 'dragstart', function (e) {
                e.dataTransfer.effectAllowed = 'copy';
                e.dataTransfer.setData('text/plain', 'palette:' + DOMUtils.attr(this, 'data-type'));
            });
        }
    }

    // ================================================================
    // Canvas background click to deselect
    // ================================================================

    function setupCanvasDeselect() {
        let canvas = DOMUtils.getElement('pd-canvas-content');
        DOMUtils.on(canvas, 'click', function (e) {
            if (e.target === canvas || DOMUtils.hasClass(e.target, 'pd-empty-msg')) {
                if (currentView)
                    selectedNodeId = currentView;
                else
                    selectedNodeId = null;
                render();
            }
        });
    }

    // ================================================================
    // Properties panel
    // ================================================================

    function renderProperties() {
        let propsEl = DOMUtils.getElement('pd-props-content');
        if (!propsEl)
            return;

        if (!selectedNodeId) {
            DOMUtils.html(propsEl, '<p class="pd-props-hint">Select an element to edit its properties.</p>');
            return;
        }

        let node = findNode(selectedNodeId);
        if (!node) {
            DOMUtils.html(propsEl, '<p class="pd-props-hint">Select an element to edit its properties.</p>');
            return;
        }

        let html = '<div class="pd-props-type">' + escHtml(typeLabel(node.type)) + '</div>';
        html += '<div class="pd-props-nodeid">Node: ' + escHtml(node.nodeId) + '</div>';

        let keys = Object.keys(node.attrs);
        for (let i = 0; i < keys.length; i++) {
            let key = keys[i];
            let val = node.attrs[key];
            if (isBooleanAttr(key)) {
                let checked = val ? ' checked' : '';
                html += '<div class="pd-prop-row">'
                    + '<label style="display:flex; align-items:center; gap:6px; cursor:pointer;">'
                    + '<input class="pd-prop-bool" type="checkbox"'
                    + ' data-attr="' + escAttr(key) + '"' + checked + '>'
                    + '<span class="pd-prop-label" style="margin-bottom:0">' + escHtml(key) + '</span>'
                    + '</label>'
                    + '</div>';
            } else {
                html += '<div class="pd-prop-row">'
                    + '<label class="pd-prop-label">' + escHtml(key) + '</label>'
                    + '<input class="pd-prop-input" type="text"'
                    + ' data-attr="' + escAttr(key) + '"'
                    + ' value="' + escAttr(val) + '">'
                    + '</div>';
            }
        }

        DOMUtils.html(propsEl, html);

        let inputs = DOMUtils.findAll(propsEl, '.pd-prop-input');
        for (let i = 0; i < inputs.length; i++) {
            DOMUtils.on(inputs[i], 'focus', onPropFocus);
            DOMUtils.on(inputs[i], 'input', onPropInput);
            DOMUtils.on(inputs[i], 'blur', onPropBlur);
        }

        let bools = DOMUtils.findAll(propsEl, '.pd-prop-bool');
        for (let i = 0; i < bools.length; i++)
            DOMUtils.on(bools[i], 'change', onPropBoolChange);
    }

    let propUndoPushed = false;
    let propFocusSnapshot = null;

    function onPropFocus() {
        propUndoPushed = false;
        propFocusSnapshot = takeSnapshot();
    }

    function onPropInput() {
        if (!propUndoPushed && propFocusSnapshot) {
            undoStack.push(propFocusSnapshot);
            if (undoStack.length > MAX_UNDO)
                undoStack.shift();
            redoStack = [];
            updateUndoRedoState();
            propUndoPushed = true;
        }

        let attr = DOMUtils.attr(this, 'data-attr');
        let val = DOMUtils.val(this);

        let node = findNode(selectedNodeId);
        if (node) {
            node.attrs[attr] = val;
            renderCanvas();
        }
    }

    function onPropBlur() {
        propUndoPushed = false;
        propFocusSnapshot = null;
    }

    function onPropBoolChange() {
        pushUndo();
        let attr = DOMUtils.attr(this, 'data-attr');
        let node = findNode(selectedNodeId);
        if (node) {
            node.attrs[attr] = DOMUtils.prop(this, 'checked') ? 'true' : '';
            renderCanvas();
        }
    }

    // ================================================================
    // Save (download design HTML file)
    // ================================================================

    function saveHtmlFile() {
        if (nodes.length === 0) {
            Utils.showMessage('Save', 'Nothing to save. Add some components first.');
            return;
        }
        DOMUtils.downloadFile('page-design.html', serializeDesignHtml());
    }

    // ================================================================
    // Load (read design HTML file back into designer)
    // ================================================================

    function loadHtmlFile() {
        let input = DOMUtils.create('input', { type: 'file', accept: '.html,.htm' });
        DOMUtils.on(input, 'change', function () {
            let files = DOMUtils.prop(input, 'files');
            if (!files || files.length === 0)
                return;
            let reader = new FileReader();
            reader.onload = function () {
                parseAndLoadFile(reader.result);
            };
            reader.readAsText(files[0]);
        });
        DOMUtils.click(input);
    }

    function parseAndLoadFile(fileContent) {
        let tmp = DOMUtils.create('div');
        DOMUtils.html(tmp, fileContent);

        let parsedNodes = [];

        // Strip base flex properties to recover user-added style
        function stripBaseStyle(styleStr) {
            let baseProps = ['display', 'flex-direction', 'align-items', 'gap'];
            let parts = styleStr.split(';');
            let userParts = [];
            for (let i = 0; i < parts.length; i++) {
                let part = parts[i].trim();
                if (!part)
                    continue;
                let propName = part.split(':')[0].trim().toLowerCase();
                if (baseProps.indexOf(propName) === -1)
                    userParts.push(part);
            }
            return userParts.join('; ');
        }

        // Detect if a <div> is a flex container and return direction
        function detectContainerDir(el) {
            let style = DOMUtils.attr(el, 'style') || '';
            if (style.indexOf('flex-direction:row') !== -1 || style.indexOf('flex-direction: row') !== -1)
                return 'horizontal';
            if (style.indexOf('flex-direction:column') !== -1 || style.indexOf('flex-direction: column') !== -1)
                return 'vertical';
            return null;
        }

        // Read all model attrs from an HTML element.
        // For boolean attrs, presence means 'true'.
        // For value attrs, read the attribute value.
        function readAttrsFromElement(el, attrs) {
            let keys = Object.keys(attrs);
            for (let i = 0; i < keys.length; i++) {
                let key = keys[i];
                if (key === 'id' || key === 'style' || key === 'text' || key === 'label')
                    continue;
                if (isBooleanAttr(key))
                    attrs[key] = DOMUtils.attr(el, key) !== null ? 'true' : '';
                else
                    attrs[key] = DOMUtils.attr(el, key) || '';
            }
        }

        function parseElement(el) {
            let tagName = DOMUtils.prop(el, 'tagName').toLowerCase();
            let type = null;
            let attrs;

            // Known KISS control tags
            let knownTags = [
                'numeric-input', 'text-input', 'text-label', 'push-button',
                'date-input', 'time-input', 'drop-down', 'checkbox',
                'radio-button', 'list-box', 'file-upload'
            ];

            if (tagName === 'popup') {
                let attrs = defaultAttrs('popup');
                attrs.id = DOMUtils.attr(el, 'id') || '';
                attrs.width = DOMUtils.attr(el, 'width') || '500px';
                attrs.height = DOMUtils.attr(el, 'height') || '300px';

                let bodyEl = null;
                let elChildren = DOMUtils.children(el);
                for (let ci = 0; ci < elChildren.length; ci++) {
                    let childEl = elChildren[ci];
                    let childTag = DOMUtils.prop(childEl, 'tagName').toLowerCase();
                    if (childTag === 'popup-title') {
                        attrs.title = DOMUtils.text(childEl) || '';
                        attrs['title-id'] = DOMUtils.attr(childEl, 'id') || '';
                    } else if (childTag === 'popup-body')
                        bodyEl = childEl;
                }

                let node = { nodeId: generateNodeId(), type: 'popup', attrs: attrs, children: [] };
                if (bodyEl) {
                    let bodyChildren = DOMUtils.children(bodyEl);
                    for (let ci = 0; ci < bodyChildren.length; ci++) {
                        let childNode = parseElement(bodyChildren[ci]);
                        if (childNode)
                            node.children.push(childNode);
                    }
                }
                return node;
            }

            if (knownTags.indexOf(tagName) !== -1) {
                type = tagName;
                attrs = defaultAttrs(type);
                attrs.id = DOMUtils.attr(el, 'id') || '';
                attrs.style = DOMUtils.attr(el, 'style') || '';
                readAttrsFromElement(el, attrs);
                // Content-based attrs
                if (type === 'text-label')
                    attrs.text = DOMUtils.text(el) || 'Label';
                else if (type === 'push-button')
                    attrs.label = DOMUtils.text(el) || 'Button';
            } else if (tagName === 'div') {
                let dir = detectContainerDir(el);
                if (dir) {
                    type = dir;
                    attrs = defaultAttrs(type);
                    attrs.id = DOMUtils.attr(el, 'id') || '';
                    attrs.style = stripBaseStyle(DOMUtils.attr(el, 'style') || '');
                } else {
                    // Non-container div is treated as a grid
                    type = 'grid';
                    attrs = defaultAttrs(type);
                    attrs.id = DOMUtils.attr(el, 'id') || '';
                    attrs.style = DOMUtils.attr(el, 'style') || '';
                }
            } else {
                return null;
            }

            let node = { nodeId: generateNodeId(), type: type, attrs: attrs };

            if (isContainer(type)) {
                node.children = [];
                let children = DOMUtils.children(el);
                for (let i = 0; i < children.length; i++) {
                    let childNode = parseElement(children[i]);
                    if (childNode)
                        node.children.push(childNode);
                }
            }

            return node;
        }

        let topElements = DOMUtils.children(tmp);
        for (let i = 0; i < topElements.length; i++) {
            let node = parseElement(topElements[i]);
            if (node)
                parsedNodes.push(node);
        }

        if (parsedNodes.length === 0) {
            Utils.showMessage('Error', 'No recognized controls found in the file.');
            return;
        }

        pushUndo();
        nodes = parsedNodes;
        currentView = null;
        selectedNodeId = null;
        render();
    }

    // ================================================================
    // Clear
    // ================================================================

    function clearDesign() {
        if (nodes.length === 0)
            return;
        Utils.yesNo('Clear Design', 'Are you sure you want to clear all components?', function () {
            pushUndo();
            nodes = [];
            currentView = null;
            selectedNodeId = null;
            render();
        });
    }

    // ================================================================
    // Keyboard shortcuts
    // ================================================================

    function keyHandler(e) {
        if (DOMUtils.hasClass(e.target, 'pd-prop-input'))
            return;

        if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
            e.preventDefault();
            undo();
            return;
        }
        if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
            e.preventDefault();
            redo();
            return;
        }
        if (e.key === 'Delete' && selectedNodeId) {
            let active = DOMUtils.getFocusedElement();
            let activeTag = active ? DOMUtils.prop(active, 'tagName') : '';
            if (activeTag === 'INPUT' || activeTag === 'TEXTAREA')
                return;
            pushUndo();
            let loc = findNodeLocation(selectedNodeId);
            if (loc)
                loc.parentArray.splice(loc.index, 1);
            selectedNodeId = null;
            render();
        }
    }

    // ================================================================
    // Toolbar
    // ================================================================

    function setupToolbar() {
        $$('pd-undo').onclick(function () {
            undo();
        });

        $$('pd-redo').onclick(function () {
            redo();
        });

        $$('pd-save').onclick(function () {
            saveHtmlFile();
        });

        $$('pd-load').onclick(function () {
            loadHtmlFile();
        });

        $$('pd-clear').onclick(function () {
            clearDesign();
        });
    }

    // ================================================================
    // Initialize
    // ================================================================

    setupToolbar();
    setupPalette();
    setupCanvasDrop();
    setupCanvasDeselect();
    DOMUtils.on(document, 'keydown', keyHandler);

    DOMUtils.on(DOMUtils.getElement('pd-view-select'), 'change', function () {
        let val = DOMUtils.val(this);
        if (val) {
            currentView = val;
            selectedNodeId = val;
        } else {
            currentView = null;
            selectedNodeId = null;
        }
        render();
    });

    //  A reload or the Back button would lose the design
    DOMUtils.preventNavigation(
        function () {
            return true;
        },
        function () {
            Utils.yesNo('Confirm', 'Are you sure you want to logout?', function () {
                Server.logout();
            });
        }
    );

    updateUndoRedoState();
    render();

})();
