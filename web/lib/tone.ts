// Mapas de "tom" (cor do Badge) por estado de domínio. Puro; usável em qualquer componente.
import type { AnalysisVerdict, JobStatus } from './services/types';

type Tone = 'green' | 'yellow' | 'red' | 'blue' | 'gray';

export function verdictTone(v: AnalysisVerdict): Tone {
  switch (v) {
    case 'healthy':
      return 'green';
    case 'watch':
    case 'learning':
      return 'yellow';
    case 'underperforming':
    case 'error':
      return 'red';
    default:
      return 'gray';
  }
}

export function jobStatusTone(s: JobStatus): Tone {
  switch (s) {
    case 'completed':
      return 'green';
    case 'running':
    case 'claimed':
      return 'blue';
    case 'pending':
      return 'yellow';
    case 'failed':
      return 'red';
    default:
      return 'gray';
  }
}
