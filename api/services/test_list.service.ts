import { BaseService } from './base.service.js';
import { testListRepository } from '../repository/test_list.repository.js';
import { createTestListSchema, updateTestListSchema } from '../validators/test_list.schema.js';

class TestListService extends BaseService {
    constructor() {
        super(
            testListRepository,
            "testList",
            {
                create: createTestListSchema,
                update: updateTestListSchema
            },
            {
                tenant: 'mixed',
                include: {
                    test: true,
                    student: true,
                    school: true
                }
            }
        );
    }
}

export default new TestListService();