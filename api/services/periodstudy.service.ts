import { BaseService, type CrudContext } from "./base.service.js";
import { periodstudyRepository } from "../repository/periodstudy.repository.js";
import {
  createPeriodstudySchema,
  updatePeriodstudySchema,
} from "../validators/periodstudy.schema.js";
import { sanitizePeriodstudyData } from "../utils/periodstudy.utils.js";

class PeriodstudyService extends BaseService {
  constructor() {
    super(
      periodstudyRepository,
      "periodstudy",
      {
        create: createPeriodstudySchema,
        update: updatePeriodstudySchema,
      },
      {
        tenant: "mixed",
      }
    );
  }

  protected override async beforeCreate(data: any, _ctx: CrudContext): Promise<any> {
    return sanitizePeriodstudyData(data);
  }

  protected override async beforeUpdate(data: any, _ctx: CrudContext): Promise<any> {
    return sanitizePeriodstudyData(data);
  }
}

export default new PeriodstudyService();