import { IMerchantsRepository } from "./repositories/merchants-repository";
import { FetchNearbyMerchantsUseCase } from "./use-cases/fetch-nearby-merchants";
import { GetAllMerchantsUseCase } from "./use-cases/get-all-merchants";
import { GetMerchantDetailsUseCase } from "./use-cases/get-merchant-details";
import { RegisterMerchantUseCase } from "./use-cases/register-merchant";
import { UpdateMerchantInfoUseCase } from "./use-cases/update-merchant-info";

export interface MerchantsModuleDeps {
  merchantsRepository: IMerchantsRepository;
}

export function createMerchantsModule(deps: MerchantsModuleDeps) {
  return {
    registerMerchant: new RegisterMerchantUseCase(deps.merchantsRepository),
    updateMerchantInfo: new UpdateMerchantInfoUseCase(deps.merchantsRepository),
    getMerchantDetails: new GetMerchantDetailsUseCase(deps.merchantsRepository),
    getAllMerchants: new GetAllMerchantsUseCase(deps.merchantsRepository),
    fetchNearbyMerchants: new FetchNearbyMerchantsUseCase(
      deps.merchantsRepository,
    ),
  };
}

export type MerchantsModule = ReturnType<typeof createMerchantsModule>;
