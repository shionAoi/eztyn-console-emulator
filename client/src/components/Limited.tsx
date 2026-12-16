import { ReactNode, useRef, useState } from 'react';
import Box from '@cloudscape-design/components/box';
import Tooltip from '@cloudscape-design/components/tooltip';

/** Red text with a "?" that explains why aws-emulator cannot do this. Without a reason, the content stays as it is. */
export function Limited({ reason, open, children }: { reason?: string; open?: boolean; children: ReactNode }) {
  const mark = useRef<HTMLSpanElement>(null);
  const [hover, setHover] = useState(false);
  if (!reason) return <>{children}</>;
  return (
    <span onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <Box variant="span" color="text-status-error">
        {children} <span ref={mark} className="limit-mark" role="img" aria-label={`Will not work: ${reason}`}>?</span>
      </Box>
      {(open || hover) && <Tooltip content={reason} getTrack={() => mark.current} />}
    </span>
  );
}

interface RenderItem { type: string; option: { value?: string; label?: string }; highlighted?: boolean }

/** renderOption for selects: marks limited values and keeps the default rendering for the rest. */
export const renderLimited = (reasonOf: (value: string) => string | undefined) => ({ item }: { item: RenderItem }) => {
  const { value = '', label = value } = item.option;
  const reason = item.type === 'item' || item.type === 'trigger' ? reasonOf(value) : undefined;
  if (!reason) return null;
  const content = <Limited reason={reason} open={item.highlighted}>{label}</Limited>;
  return item.type === 'item' ? <div className="limit-item">{content}</div> : content;
};
