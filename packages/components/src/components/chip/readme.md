# ifx-chip



<!-- Auto Generated Below -->


## Properties

| Property        | Attribute         | Description                                                                                      | Type                                            | Default      |
| --------------- | ----------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------- | ------------ |
| `actionLabel`   | `action-label`    | Visible label for an action chip (`variant="action"`). Falls back to `placeholder` when not set. | `string`                                        | `""`         |
| `ariaLabelText` | `aria-label-text` | ARIA Label text                                                                                  | `string`                                        | `undefined`  |
| `disabled`      | `disabled`        | Disabeled state                                                                                  | `boolean`                                       | `false`      |
| `href`          | `href`            | URL navigated to. When set, the chip renders as a link.                                          | `string`                                        | `undefined`  |
| `icon`          | `icon`            | Sets Icon                                                                                        | `string`                                        | `""`         |
| `placeholder`   | `placeholder`     | Placeholder text                                                                                 | `string`                                        | `""`         |
| `readOnly`      | `read-only`       | Read-only state                                                                                  | `boolean`                                       | `false`      |
| `selectable`    | `selectable`      | Makes an action chip toggle its selected state when activated.                                   | `boolean`                                       | `false`      |
| `selected`      | `selected`        | Whether a selectable action chip is selected.                                                    | `boolean`                                       | `false`      |
| `size`          | `size`            | Component size                                                                                   | `"large" \| "medium" \| "small"`                | `"medium"`   |
| `target`        | `target`          | Browsing context used for navigation.                                                            | `"_blank" \| "_parent" \| "_self"`              | `"_blank"`   |
| `theme`         | `theme`           | Visual theme                                                                                     | `"filled-dark" \| "filled-light" \| "outlined"` | `"outlined"` |
| `value`         | `value`           | Current selection (mutable)                                                                      | `string \| string[]`                            | `undefined`  |
| `variant`       | `variant`         | Selection mode                                                                                   | `"action" \| "multi" \| "single"`               | `"single"`   |


## Events

| Event       | Description                | Type                                                                                                                |
| ----------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `ifxChange` | Fires on selection change. | `CustomEvent<{ previousSelection: ChipItemSelectEvent[]; currentSelection: ChipItemSelectEvent[]; name: string; }>` |
| `ifxClick`  |                            | `CustomEvent<MouseEvent>`                                                                                           |


## Slots

| Slot | Description      |
| ---- | ---------------- |
|      | The default slot |


## Shadow Parts

| Part              | Description |
| ----------------- | ----------- |
| `"chip"`          |             |
| `"label"`         |             |
| `"label-wrapper"` |             |


## Dependencies

### Used by

 - [ifx-multiselect](../select/multi-select)
 - [ifx-table](../table-advanced-version)
 - [ifx-tabs](../tabs)

### Depends on

- [ifx-icon](../icon)
- [ifx-indicator](../indicator)

### Graph
```mermaid
graph TD;
  ifx-chip --> ifx-icon
  ifx-chip --> ifx-indicator
  ifx-multiselect --> ifx-chip
  ifx-table --> ifx-chip
  ifx-tabs --> ifx-chip
  style ifx-chip fill:#f9f,stroke:#333,stroke-width:4px
```

----------------------------------------------

*Built with [StencilJS](https://stenciljs.com/)*
