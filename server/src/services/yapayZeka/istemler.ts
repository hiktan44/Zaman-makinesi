import { DONEMLER } from './donemler';

/**
 * Dönem kimliğinden istem üretir. Bilinmeyen ama yıl içeren kimlikler (ör. pera_1890)
 * eski istemci davranışındaki gibi on yıl kalıbına düşer. İstemci serbest istem gönderemez.
 */
export function donemIstemi(kimlik: string): { istem: string; yedekIstem: string } | null {
  const donem = DONEMLER.find(d => d.id === kimlik);
  if (donem) {
    return {
      istem: donem.promptEn,
      yedekIstem: `Photorealistic portrait in authentic ${donem.titleEn} clothing, period setting, highly detailed facial features, historical lighting, 8k resolution`,
    };
  }
  const yil = kimlik.match(/\d{3,4}/);
  if (!yil) return null;
  const onYil = `${yil[0]}s`;
  return {
    istem: `Photorealistic portrait in authentic ${onYil} fashion, period clothing, hairstyle, vintage photographic film aesthetic, masterpiece quality, 8k`,
    yedekIstem: `Photorealistic historical photo from the ${onYil}, authentic costume and background, 8k`,
  };
}

export function videoIstemi(not: string): string {
  return [
    'Cinematic ultra-realistic 9:16 portrait video starting directly from the input photo.',
    'The person in the photo comes to life immediately: breathing deeply with natural chest expansion, smiling warmly, making direct eye contact, with natural head movement and wind blowing dynamically through their hair.',
    'Dramatically transform the clothing in real time with continuous motion:',
    "A glowing vertical sweep of golden and cyan temporal energy washes over the person's torso. As this glowing light passes over the body, their clothes dynamically morph across historical eras:",
    '1. Modern clothing magically dissolves into an authentic 1920s Great Gatsby vintage beaded dress with swaying pearl necklaces and shimmering fringe tassels.',
    '2. Then seamlessly transforms into a 1550 Ottoman imperial silk velvet kaftan embroidered with golden thread and royal emerald brooches.',
    '3. Then shifts into an 1885 Wild West cowboy leather vest with a shining silver sheriff star.',
    '4. Finally electrifies into a 2077 Cyberpunk neon illuminated tech jacket with pulsing cyber circuits.',
    'The facial features, gaze, identity, and background remain 100% stable and consistent.',
    'Continuous slow push-in camera, hyperrealistic cloth physics, rich fabric wrinkling and flowing, masterpiece quality, 60fps, 4K render.',
    not ? `Director note: ${not}.` : '',
  ].filter(Boolean).join(' ');
}
