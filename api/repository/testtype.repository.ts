import { BaseRepository } from "./base/base.repository.js";

class TesttypeRepository extends BaseRepository {
    constructor() {
        super("testtype");
    }
}

export const testtypeRepository = new TesttypeRepository();