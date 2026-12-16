import { NormalizedSchema } from '@smithy/core/schema';

function fieldKind(member: NormalizedSchema) {
  if (member.isListSchema()) return 'array';
  if (member.isStructSchema() || member.isMapSchema()) return 'object';
  if (member.isBooleanSchema()) return 'boolean';
  if (member.isNumericSchema()) return 'number';
  if (member.isStringSchema()) return 'string';
  if (member.isBlobSchema()) return 'blob';
  if (member.isTimestampSchema()) return 'timestamp';
  return 'json';
}

// Public Smithy static operations store the input reference at [4]. Only expose
// immediate members; models can contain recursive shapes (e.g. DynamoDB).
export function describeInput(operation: unknown) {
  if (!Array.isArray(operation) || operation[0] !== 9) throw new Error('SDK operation schema is not available');
  const input = NormalizedSchema.of(operation[4]);
  if (input.isUnitSchema()) return { fields: [] };
  const shape = input.getSchema();
  if (!Array.isArray(shape) || shape[0] !== 3) throw new Error('Unsupported SDK input shape');
  // Generated structures put required members first, followed by optional ones.
  const requiredCount = shape[6] ?? 0;
  const fields = Array.from(input.structIterator(), ([name, member], i) => {
    const child = member.isListSchema() ? member.getValueSchema() : member;
    const members = child.isStructSchema() ? Array.from(child.structIterator(), ([key]) => key) : undefined;
    return {
      name, kind: fieldKind(member), required: i < requiredCount,
      sensitive: !!member.getMergedTraits().sensitive, members,
    };
  });
  return { fields };
}
