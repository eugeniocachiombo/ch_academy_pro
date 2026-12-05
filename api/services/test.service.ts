import { BaseService } from './base.service.js';
import { testRepository } from '../repository/test.repository.js';
import { createTestSchema, updateTestSchema } from '../validators/test.schema.js';

class TestService extends BaseService {
    constructor() {
        super(
            testRepository,
            "test",
            {
                create: createTestSchema,
                update: updateTestSchema
            },
            {
                tenant: 'mixed',
                include: {
                    groupconfig: true,
                    subject: true,
                    testtype: true,
                    periodstudy: true,
                    year: true,
                    school: true,
                    test_lists: {
                        include: {
                            student: true
                        }
                    }
                }
            }
        );
    }
}

export default new TestService();