import express, { Router } from 'express';
import { donemGorseli, videoBaslat, videoDurumGetir } from '../controllers/yapayZekaController';
import { authenticateToken } from '../middleware/authMiddleware';
import { hizSiniri } from '../services/hizSiniri';

const router = Router();

// Fotoğraf taşıyan gövdeler büyük olabilir; ayrıştırma kimlik ve hız denetiminden SONRA yapılır,
// böylece oturumsuz istekler 12 MB gövde okutamaz.
const govde = express.json({ limit: '12mb' });

// POST /api/ai/donem-gorseli { image: dataURL, eraId } -> { image: dataURL, kalanKredi }
router.post('/donem-gorseli', hizSiniri('ai_gorsel_ip'), authenticateToken, hizSiniri('ai_gorsel'), govde, donemGorseli);

// POST /api/ai/video { image: dataURL, kalite: 'sinematik'|'hd'|'hizli', not?: string } -> 202 { isId }
router.post('/video', hizSiniri('ai_video_ip'), authenticateToken, hizSiniri('ai_video'), govde, videoBaslat);

// GET /api/ai/video/:id -> { durum: 'bekliyor'|'tamam'|'hata', ... }
router.get('/video/:id', authenticateToken, hizSiniri('ai_video_durum'), videoDurumGetir);

export default router;
