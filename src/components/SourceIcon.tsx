import type { Source } from '../types/trakr';
import Icon from './Icon';

const BRAND_LOGOS: Record<string, string> = {
  gcash: '/gcash_icon.png',
  maribank: '/maribank_icon.png',
  maya: '/maya_icon.png',
};

export function getBrandLogo(source: Pick<Source, 'name' | 'icon'>): string | undefined {
  const key = source.name.trim().toLowerCase();
  return BRAND_LOGOS[key] ?? BRAND_LOGOS[source.icon.trim().toLowerCase()];
}

export default function SourceIcon({
  source,
  size = 17,
}: {
  source: Pick<Source, 'name' | 'icon'>;
  size?: number;
}) {
  const logo = getBrandLogo(source);
  if (logo) {
    return (
      <img
        src={logo}
        alt={source.name}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          borderRadius: 'inherit',
          display: 'block',
        }}
      />
    );
  }
  return <Icon name={source.icon} size={size} />;
}
