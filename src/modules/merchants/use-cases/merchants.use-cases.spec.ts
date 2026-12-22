import { beforeEach, describe, expect, it } from "vitest";
import { createTestContainer, TestContainerContext } from "~/app/container";
import {
  IncompleteAddressUpdateError,
  MerchantAlreadyExistsError,
  ResourceNotFoundError,
} from "~/shared/errors/domain-errors";

describe("Merchants Module Use Cases", () => {
  let ctx: TestContainerContext;

  beforeEach(() => {
    ctx = createTestContainer();
  });

  it("registers merchants with cleaned CNPJ and prevents duplicate tax IDs", async () => {
    const { merchant } = await ctx.container.merchants.registerMerchant.execute(
      {
        name: "Coffee House Ltda",
        address: "Av Paulista, 1000",
        tax_identification: "11.222.333/0001-81",
        latitude: -23.561414,
        longitude: -46.655881,
      },
    );

    expect(merchant.tax_identification).toBe("11222333000181");

    await expect(
      ctx.container.merchants.registerMerchant.execute({
        name: "Duplicate",
        address: null,
        tax_identification: "11222333000181",
        latitude: -23.561414,
        longitude: -46.655881,
      }),
    ).rejects.toBeInstanceOf(MerchantAlreadyExistsError);
  });

  it("searches merchants by formatted CNPJ as well as name", async () => {
    await ctx.container.merchants.registerMerchant.execute({
      name: "Padaria Central",
      address: "Rua A, 10",
      tax_identification: "11222333000181",
      latitude: -23.561414,
      longitude: -46.655881,
    });

    const byFormattedCnpj =
      await ctx.container.merchants.getAllMerchants.execute({
        query: "11.222.333/0001-81",
        page: 1,
      });

    expect(byFormattedCnpj.totalCount).toBe(1);
    expect(byFormattedCnpj.merchants[0].name).toBe("Padaria Central");
  });

  it("blocks partial coordinate updates and address updates without coordinates", async () => {
    const { merchant } = await ctx.container.merchants.registerMerchant.execute(
      {
        name: "Loja Sul",
        address: "Rua B, 20",
        tax_identification: "11222333000181",
        latitude: -23.561414,
        longitude: -46.655881,
      },
    );

    await expect(
      ctx.container.merchants.updateMerchantInfo.execute({
        id: merchant.id,
        latitude: -23.57,
      }),
    ).rejects.toBeInstanceOf(IncompleteAddressUpdateError);

    await expect(
      ctx.container.merchants.updateMerchantInfo.execute({
        id: merchant.id,
        address: "Nova Rua, 99",
      }),
    ).rejects.toBeInstanceOf(IncompleteAddressUpdateError);

    const updated = await ctx.container.merchants.updateMerchantInfo.execute({
      id: merchant.id,
      address: "Nova Rua, 99",
      latitude: -23.57,
      longitude: -46.66,
      isActive: false,
    });

    expect(updated.merchant.address).toBe("Nova Rua, 99");
    expect(updated.merchant.is_active).toBe(false);
  });

  it("returns active nearby merchants within 10km sorted by closest distance", async () => {
    await ctx.container.merchants.registerMerchant.execute({
      name: "Far Merchant (5km)",
      address: null,
      tax_identification: "11222333000181",
      latitude: -23.6064,
      longitude: -46.655881,
    });

    await ctx.container.merchants.registerMerchant.execute({
      name: "Very Close Merchant (50m)",
      address: null,
      tax_identification: "45997418000153",
      latitude: -23.5618,
      longitude: -46.655881,
    });

    await ctx.container.merchants.registerMerchant.execute({
      name: "Too Far Merchant (30km)",
      address: null,
      tax_identification: "00000000000191",
      latitude: -23.85,
      longitude: -46.655881,
    });

    const { merchants } =
      await ctx.container.merchants.fetchNearbyMerchants.execute({
        userLatitude: -23.561414,
        userLongitude: -46.655881,
      });

    expect(merchants).toHaveLength(2);
    expect(merchants[0].name).toBe("Very Close Merchant (50m)");
    expect(merchants[1].name).toBe("Far Merchant (5km)");

    await expect(
      ctx.container.merchants.getMerchantDetails.execute({
        merchantId: "missing",
      }),
    ).rejects.toBeInstanceOf(ResourceNotFoundError);
  });

  it("resets verification status when address or coordinates change, but preserves it on non-location updates", async () => {
    const { merchant } = await ctx.container.merchants.registerMerchant.execute(
      {
        name: "Farmacia Vida",
        address: "Rua X, 100",
        tax_identification: "11222333000181",
        latitude: -23.561414,
        longitude: -46.655881,
      },
    );

    const verifiedAt = new Date("2026-06-15T15:00:00.000Z");
    merchant.verification_status = "VERIFIED";
    merchant.verified_at = verifiedAt;
    merchant.last_decision_audit_id = "audit-123";
    await ctx.merchantsRepository.save(merchant);

    // Updating only name keeps verification status intact
    const renamed = await ctx.container.merchants.updateMerchantInfo.execute({
      id: merchant.id,
      name: "Farmacia Vida Nova",
    });
    expect(renamed.merchant.verification_status).toBe("VERIFIED");
    expect(renamed.merchant.verified_at).toEqual(verifiedAt);
    expect(renamed.merchant.last_decision_audit_id).toBe("audit-123");

    // Updating coordinates resets verification status
    const relocated = await ctx.container.merchants.updateMerchantInfo.execute({
      id: merchant.id,
      address: "Rua Y, 200",
      latitude: -23.57,
      longitude: -46.66,
    });
    expect(relocated.merchant.verification_status).toBe("UNVERIFIED");
    expect(relocated.merchant.verified_at).toBeNull();
    expect(relocated.merchant.last_decision_audit_id).toBeNull();

    // Updating coordinates on a FRAUD_SUSPECT merchant does not clear the fraud flag
    relocated.merchant.verification_status = "FRAUD_SUSPECT";
    relocated.merchant.last_decision_audit_id = "fraud-audit-1";
    await ctx.merchantsRepository.save(relocated.merchant);

    const fraudRelocated =
      await ctx.container.merchants.updateMerchantInfo.execute({
        id: merchant.id,
        address: "Rua Z, 300",
        latitude: -23.58,
        longitude: -46.67,
      });
    expect(fraudRelocated.merchant.verification_status).toBe("FRAUD_SUSPECT");
    expect(fraudRelocated.merchant.last_decision_audit_id).toBe(
      "fraud-audit-1",
    );
  });
});
