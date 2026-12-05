import { BaseService } from './base.service.js';
import { testtypeRepository } from '../repository/testtype.repository.js';
import { createTesttypeSchema, updateTesttypeSchema } from '../validators/testtype.schema.js';

class TesttypeService extends BaseService {
    constructor() {
        super(
            testtypeRepository,
            "testtype",
            {
                create: createTesttypeSchema,
                update: updateTesttypeSchema
            },
            {
                tenant: 'mixed',
                include: {
                    school: true,
                    periodtests: true,
                    tests: true
                }
            }
        );
    }
}

export default new TesttypeService();