import { BaseRepository } from "./base/base.repository.js";

class TestRepository extends BaseRepository {
    constructor() {
        super("test");
    }
}

export const testRepository = new TestRepository();