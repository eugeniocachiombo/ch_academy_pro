import { BaseService } from './base.service.js';
import { periodtestRepository } from '../repository/periodtest.repository.js';
import { createPeriodtestSchema, updatePeriodtestSchema } from '../validators/periodtest.schema.js';

class PeriodtestService extends BaseService {
    constructor() {
        super(
            periodtestRepository,
            "periodtest",
            {
                create: createPeriodtestSchema,
                update: updatePeriodtestSchema
            },
            {
                tenant: 'mixed',
                include: {
                    school: true,
                    year: true,
                    testtype: true,
                    periodstudy: true,
                    tests: true
                }
            }
        );
    }
}

export default new PeriodtestService();