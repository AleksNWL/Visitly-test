import { registerDecorator } from 'class-validator';
import { BANNED_WORD_PATTERNS } from './constants/banned-words';
export function IsSafeUserText(): PropertyDecorator {
  return (target, property) => registerDecorator({
    name: 'isSafeUserText', target: target.constructor, propertyName: String(property),
    options: {message:'Текст содержит недопустимые символы или слова'},
    validator: {validate(value:unknown) {
      if(value==null) return true;
      if(typeof value!=='string') return false;
      const normalized=value.trim().toLowerCase().replace(/ё/g,'е');
      return !/[<>]/.test(normalized) && !BANNED_WORD_PATTERNS.some(re=>re.test(normalized));
    }}
  });
}
/** Preserve invalid items so class-validator rejects the entire request, not just individual items. */
export function normalizeServiceIds(value: unknown): unknown {
  if (value === undefined || value === null) return value;
  const parts = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [value];
  return parts.map((v) => typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v) : v);
}

export function phoneKey(v: string | null | undefined): string | null {
  if (!v || !/^\+?[\d\s().-]+$/.test(v.trim())) return null;
  let n = v.replace(/\D/g, '');
  if (!v.trim().startsWith('+') && n.startsWith('8')) {
    if (n.length !== 11) return null;
    n = '7' + n.slice(1);
  }
  if (n.startsWith('7') && n.length !== 11) return null;
  return /^[1-9]\d{7,14}$/.test(n) ? '+' + n : null;
}
