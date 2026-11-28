import { BaseRepository } from "./base/base.repository.js";

class PeriodstudyRepository extends BaseRepository {
    constructor() {
        super("periodstudy");
    }
}

export const periodstudyRepository = new PeriodstudyRepository();