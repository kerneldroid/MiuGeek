// Immutable theme snapshot and unprivileged widget tools for trusted local modules.
// JSON recipes never execute code and have no direct access to storage or networking.
export { getTheme, subscribeTheme } from '../mini-material3/index.js'
export { endpointFor, maxRecipeBytes, maxWidgets, parseWidget, validateWidget, resolveWidgetValue, widgetApiVersion, widgetDataOrigins, widgetSourceKinds } from './schema.js'
export { createWidget } from './render.js'
