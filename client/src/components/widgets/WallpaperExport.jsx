import { forwardRef } from 'react';
import { getSkyBand } from '@life-os/shared';
import { cloudinaryOptimizedUrl } from '../../lib/utils.js';

const BAND_GRADIENT = {
  dawn: 'linear-gradient(180deg, #A9C4EB 0%, #F7B8A0 100%)',
  day: 'linear-gradient(180deg, #7EB6F0 0%, #DDEEFF 100%)',
  dusk: 'linear-gradient(180deg, #5B4B8A 0%, #F28C6F 100%)',
  night: 'linear-gradient(180deg, #0F1B3D 0%, #2A3A6B 100%)',
};

/**
 * Off-screen export frame rendered at exact 1080x1920 (portrait) or 1920x1080 (landscape).
 * Uses crossOrigin="anonymous" for Cloudinary images so html-to-image captures cleanly.
 */
export const WallpaperExportFrame = forwardRef(function WallpaperExportFrame(
  { vision, orientation = 'portrait' },
  ref,
) {
  const isPortrait = orientation === 'portrait';
  const width = isPortrait ? 1080 : 1920;
  const height = isPortrait ? 1920 : 1080;
  const band = getSkyBand(new Date(), 'Asia/Kolkata');
  const darkText = band === 'dawn' || band === 'day';
  const textColor = darkText ? '#14213D' : '#F7F9FC';
  const categories = vision?.categories || [];

  return (
    <div
      ref={ref}
      style={{
        width: `${width}px`,
        height: `${height}px`,
        background: BAND_GRADIENT[band] || BAND_GRADIENT.night,
        color: textColor,
        fontFamily: 'Figtree, system-ui, sans-serif',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: isPortrait ? '96px 72px' : '72px 96px',
        boxSizing: 'border-box',
      }}
    >
      <div>
        <div
          style={{
            fontSize: isPortrait ? '36px' : '28px',
            fontWeight: 600,
            opacity: 0.85,
            marginBottom: '20px',
          }}
        >
          2027 Life-OS Vision
        </div>
        <h1
          style={{
            fontFamily: '"Bricolage Grotesque", system-ui, sans-serif',
            fontSize: isPortrait ? '78px' : '64px',
            fontWeight: 700,
            lineHeight: 1.08,
            margin: 0,
          }}
        >
          {vision?.anchor_quote || 'Make 2027 yours.'}
        </h1>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isPortrait ? '1fr' : 'repeat(3, 1fr)',
          gap: '36px',
          flex: 1,
          margin: isPortrait ? '64px 0' : '48px 0',
        }}
      >
        {categories.slice(0, 3).map((cat) => (
          <div
            key={cat.id}
            style={{
              background: darkText ? 'rgba(255,255,255,0.68)' : 'rgba(20,33,61,0.52)',
              borderRadius: '28px',
              padding: '32px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                fontFamily: '"Bricolage Grotesque", system-ui, sans-serif',
                fontSize: isPortrait ? '38px' : '30px',
                fontWeight: 700,
              }}
            >
              {cat.name}
            </div>
            <div
              style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', alignContent: 'flex-start' }}
            >
              {(cat.items || []).map((item) => {
                if (item.type === 'image') {
                  return (
                    <img
                      key={item.id}
                      src={cloudinaryOptimizedUrl(item.content, 600)}
                      alt={item.caption || ''}
                      crossOrigin="anonymous"
                      style={{
                        width: isPortrait ? '200px' : '160px',
                        height: isPortrait ? '200px' : '160px',
                        objectFit: 'cover',
                        borderRadius: '18px',
                      }}
                    />
                  );
                }
                if (item.type === 'sticker') {
                  return (
                    <div
                      key={item.id}
                      style={{
                        background: '#F2A61D',
                        color: '#14213D',
                        borderRadius: '18px',
                        padding: '12px 22px',
                        fontSize: '30px',
                        fontWeight: 700,
                      }}
                    >
                      {item.content}
                    </div>
                  );
                }
                return (
                  <div
                    key={item.id}
                    style={{
                      background: darkText ? 'rgba(20,33,61,0.08)' : 'rgba(255,255,255,0.12)',
                      borderRadius: '16px',
                      padding: '14px 20px',
                      fontSize: isPortrait ? '28px' : '22px',
                      fontWeight: 500,
                    }}
                  >
                    {item.content}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div
        style={{ display: 'flex', justifyContent: 'space-between', fontSize: '26px', opacity: 0.8 }}
      >
        <span>Drop the icks · Picture the year · Do today</span>
        <span>2027</span>
      </div>
    </div>
  );
});
