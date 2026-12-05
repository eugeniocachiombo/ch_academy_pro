import { BaseRepository } from "./base/base.repository.js";

class PeriodtestRepository extends BaseRepository {
    constructor() {
        super("periodtest");
    }
}

export const periodtestRepository = new PeriodtestRepository();