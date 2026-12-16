import { Children, Fragment, isValidElement, ReactNode, useState } from 'react';
import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import CollectionPreferences, { CollectionPreferencesProps } from '@cloudscape-design/components/collection-preferences';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';

interface Props<T> {
  title: string;
  description?: ReactNode;
  items: T[] | undefined;
  loading: boolean;
  columns: TableProps.ColumnDefinition<T>[];
  trackBy: string | ((item: T) => string);
  onReload?: () => void;
  /** Header buttons; receives the selected item. */
  actions?: (selected: T | undefined) => ReactNode;
  onSelect?: (item: T | undefined) => void;
  variant?: TableProps.Variant;
  /** Shown in the empty state, e.g. a "Create" button. */
  emptyAction?: ReactNode;
}

const PAGE_SIZES = [10, 25, 50, 100].map((value) => ({ value, label: `${value} resources` }));

function loadPrefs(key: string, columns: { id?: string }[]): CollectionPreferencesProps.Preferences {
  const defaults = {
    pageSize: 25, wrapLines: false, stripedRows: false, contentDensity: 'comfortable' as const,
    contentDisplay: columns.map((c) => ({ id: c.id!, visible: true })),
  };
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    // Columns can change between versions: keep saved order/visibility only for columns that still exist.
    if (saved?.contentDisplay?.length === columns.length && saved.contentDisplay.every((c: { id: string }) => columns.some((x) => x.id === c.id))) return { ...defaults, ...saved };
    return saved ? { ...defaults, ...saved, contentDisplay: defaults.contentDisplay } : defaults;
  } catch {
    return defaults;
  }
}

/** Console-style resource table: filter, sorting, pagination, preferences, single selection. */
export default function ResourceTable<T>({ title, description, items, loading, columns, trackBy, onReload, actions, onSelect, variant = 'full-page', emptyAction }: Props<T>) {
  const prefsKey = `prefs:${title}`;
  const [prefs, setPrefs] = useState(() => loadPrefs(prefsKey, columns));
  const [selected, setSelected] = useState<T[]>([]);
  // "Your VPCs" → "VPCs", "Load balancers" → "load balancers" (acronyms keep their case).
  const noun = title.replace(/^(Your|All) /, '').split(' ').map((w) => (/[A-Z]{2}/.test(w) ? w : w.toLowerCase())).join(' ');
  const { items: page, collectionProps, filterProps, paginationProps, filteredItemsCount, actions: collection } = useCollection(items ?? [], {
    filtering: {
      empty: (
        <Box textAlign="center" color="inherit">
          <SpaceBetween size="m">
            <b>No {noun}</b>
            {emptyAction}
          </SpaceBetween>
        </Box>
      ),
      noMatch: (
        <Box textAlign="center" color="inherit">
          <SpaceBetween size="m">
            <b>No matches</b>
            <Button onClick={() => collection.setFiltering('')}>Clear filter</Button>
          </SpaceBetween>
        </Box>
      ),
    },
    pagination: { pageSize: prefs.pageSize },
    sorting: {},
  });
  // Drop a selection that no longer exists after reload.
  const current = selected[0] && items?.includes(selected[0]) ? selected[0] : undefined;
  const buttons = actions?.(current);
  const actionItems = isValidElement<{ children: ReactNode }>(buttons) && buttons.type === Fragment
    ? Children.toArray(buttons.props.children) : buttons;
  const count = items ? (current ? `(1/${items.length})` : `(${items.length})`) : undefined;

  return (
    <Table
      {...collectionProps}
      variant={variant === 'full-page' ? 'container' : variant}
      items={page}
      loading={loading}
      loadingText={`Loading ${noun}`}
      columnDefinitions={columns}
      columnDisplay={prefs.contentDisplay}
      wrapLines={prefs.wrapLines}
      stripedRows={prefs.stripedRows}
      contentDensity={prefs.contentDensity}
      resizableColumns
      stickyHeader={variant === 'full-page'}
      trackBy={trackBy}
      selectionType={actions || onSelect ? 'single' : undefined}
      selectedItems={current ? [current] : []}
      onSelectionChange={({ detail }) => { setSelected(detail.selectedItems); onSelect?.(detail.selectedItems[0]); }}
      ariaLabels={{
        selectionGroupLabel: 'Items selection',
        itemSelectionLabel: (_, item) => `Select ${typeof trackBy === 'function' ? trackBy(item) : String((item as Record<string, unknown>)[trackBy])}`,
      }}
      header={
        <Header
          variant={variant === 'full-page' ? 'awsui-h1-sticky' : 'h2'}
          counter={count}
          description={description}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              {onReload && <Button iconName="refresh" ariaLabel={`Refresh ${noun}`} onClick={onReload} loading={loading && !!items} />}
              {actionItems}
            </SpaceBetween>
          }
        >
          {title}
        </Header>
      }
      filter={<TextFilter {...filterProps} filteringPlaceholder={`Find ${noun}`} countText={`${filteredItemsCount ?? 0} match${filteredItemsCount === 1 ? '' : 'es'}`} />}
      pagination={<Pagination {...paginationProps} />}
      preferences={
        <CollectionPreferences
          title="Preferences"
          confirmLabel="Confirm"
          cancelLabel="Cancel"
          preferences={prefs}
          onConfirm={({ detail }) => { setPrefs(detail); localStorage.setItem(prefsKey, JSON.stringify(detail)); }}
          pageSizePreference={{ title: 'Page size', options: PAGE_SIZES }}
          wrapLinesPreference={{ label: 'Wrap lines', description: 'Select to see all the text and wrap the lines' }}
          stripedRowsPreference={{ label: 'Striped rows', description: 'Select to add alternating shaded rows' }}
          contentDensityPreference={{ label: 'Compact mode', description: 'Select to display content in a denser, more compact mode' }}
          contentDisplayPreference={{
            title: 'Column preferences',
            description: 'Customize the columns visibility and order.',
            options: columns.map((c) => ({ id: c.id!, label: typeof c.header === 'string' ? c.header : c.id!, alwaysVisible: c === columns[0] })),
          }}
        />
      }
    />
  );
}
