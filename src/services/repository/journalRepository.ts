import type { CoupleJournal } from '../../features/couple-journal/coupleJournal';

/**
 * 1단계(로컬 우선)와 2단계(DayTwo API 동기화) 사이의 저장소 경계.
 * 화면과 훅은 이 인터페이스만 의존하므로, 추후 API 연동 시 구현체만 교체할 수 있다.
 */
export interface JournalRepository {
  readonly mode: 'local' | 'remote';
  loadCached?(): Promise<CoupleJournal | null>;
  load(): Promise<CoupleJournal>;
  save(journal: CoupleJournal): Promise<CoupleJournal | void>;
}
