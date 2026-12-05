import { BaseRepository } from "./base/base.repository.js";

class TestListRepository extends BaseRepository {
    constructor() {
        super("testList");
    }
}

export const testListRepository = new TestListRepository();