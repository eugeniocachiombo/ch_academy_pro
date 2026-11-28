import { BaseService, type CrudContext } from "./base.service.js";
import { periodstudyRepository } from "../repository/periodstudy.repository.js";
import {
  createPeriodstudySchema,
  updatePeriodstudySchema,
} from "../validators/periodstudy.schema.js";
import {
  deactivateOtherActivePeriodstudies,
  sanitizePeriodstudyData,
} from "../utils/periodstudy.utils.js";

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

  protected override async beforeCreate(data: any, ctx: CrudContext): Promise<any> {
    const cleanData = sanitizePeriodstudyData(data);
    if (cleanData?.isCurrent === true) {
      await deactivateOtherActivePeriodstudies(periodstudyRepository, { ...ctx, data: cleanData });
    }
    return cleanData;
  }

  protected override async beforeUpdate(data: any, ctx: CrudContext): Promise<any> {
    const cleanData = sanitizePeriodstudyData(data);
    if (cleanData?.isCurrent === true) {
      await deactivateOtherActivePeriodstudies(
        periodstudyRepository,
        { ...ctx, data: cleanData },
        data?.id
      );
    }
    return cleanData;
  }
}

export default new PeriodstudyService();