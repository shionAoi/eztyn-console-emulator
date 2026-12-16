import { applyTheme } from '@cloudscape-design/components/theming';

// Keep portal surfaces (menus, dialogs and popovers) on the workspace palette.
const accent = 'var(--accent)';
const panel = 'var(--panel)';
const line = 'var(--line)';
const ink = 'var(--ink)';
const muted = 'var(--muted)';
const field = 'var(--field)';
const hover = 'var(--hover)';
const selected = 'var(--selected)';
const contrast = 'var(--on-accent)';

applyTheme({ theme: { tokens: {
  borderWidthButton: '1px', borderWidthDropdown: '1px', colorBorderDropdownContainer: line,
  colorBackgroundDialog: panel, colorBackgroundDialogDefault: panel, colorBorderDialog: line, colorBorderDialogDefault: line, shadowDialog: 'none',
  colorTextDropdownItemDefault: ink, colorTextDropdownItemSecondary: muted,
  fontFamilyBase: 'Inter, sans-serif', fontFamilyHeading: 'Inter, sans-serif', fontFamilyDisplay: 'Inter, sans-serif',
  borderRadiusButton: '6px', borderRadiusInput: '6px', borderRadiusContainer: '8px',
  borderRadiusDropdown: '8px', borderRadiusDialog: '10px', borderRadiusCardDefault: '8px',
  borderRadiusAlert: '8px', borderRadiusFlashbar: '8px', borderRadiusPopover: '8px',
  colorBackgroundLayoutMain: 'var(--canvas)', colorBackgroundLayoutPanel: panel,
  colorBackgroundLayoutPanelContent: panel, colorBackgroundLayoutToolbar: 'var(--canvas)',
  colorBackgroundContainerContent: panel, colorBackgroundContainerHeader: panel,
  colorBackgroundCard: panel, colorBackgroundPopover: panel, colorBackgroundInputDefault: field,
  colorBackgroundControlDefault: field, colorBackgroundControlChecked: accent,
  colorBackgroundDropdownItemDefault: panel, colorBackgroundDropdownItemHover: hover,
  colorBackgroundDropdownItemSelected: selected, colorBackgroundItemSelected: selected,
  colorBackgroundButtonNormalDefault: 'var(--control)', colorBackgroundButtonNormalHover: hover,
  colorBackgroundButtonPrimaryDefault: accent, colorBackgroundButtonPrimaryHover: 'var(--accent-hover)',
  colorBackgroundButtonPrimaryActive: accent, colorBackgroundSegmentActive: selected,
  colorTextBodyDefault: ink, colorTextBodySecondary: muted, colorTextHeadingDefault: ink,
  colorTextLabel: ink, colorTextInputPlaceholder: muted, colorTextFormDefault: ink,
  colorTextButtonNormalDefault: ink, colorTextButtonNormalHover: ink, colorTextButtonNormalActive: accent,
  colorTextButtonPrimaryDefault: contrast, colorTextButtonPrimaryHover: contrast, colorTextButtonPrimaryActive: contrast,
  colorTextButtonLinkDefault: accent, colorTextButtonLinkHover: accent,
  colorTextButtonIconHover: accent, colorTextLinkDefault: accent, colorTextLinkHover: accent,
  colorTextLinkDecorationDefault: 'transparent', colorTextLinkDecorationHover: accent,
  colorTextSegmentActive: accent, colorTextStatusSuccess: accent, colorTextInteractiveActive: accent,
  colorTextInteractiveDefault: muted, colorTextInteractiveHover: ink, colorTextAccent: accent,
  colorBorderInputDefault: 'var(--outline)', colorBorderInputFocused: accent, colorBorderItemSelected: accent,
  colorBorderButtonNormalDefault: 'var(--outline)', colorBorderButtonNormalHover: muted,
  colorBorderButtonPrimaryDefault: accent, colorBorderButtonPrimaryHover: 'var(--accent-hover)',
  colorBorderButtonPrimaryActive: accent, colorBorderDividerDefault: line, colorBorderDividerSecondary: line,
  colorBorderContainerTop: line, colorBorderDropdownItemHover: line,
} } });
