import { PrismaClient, UserRoleType, ProductType } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding InsureCore synthetic database...');

  const passwordHash = await bcrypt.hash('InsureCore123!', 10);

  // 1. Roles & Permissions
  const roleDefs: Array<{ name: UserRoleType; description: string }> = [
    { name: 'POLICYHOLDER', description: 'Customer who holds policies and submits claims' },
    { name: 'AGENT', description: 'Licensed insurance agent managing assigned customers' },
    { name: 'UNDERWRITER', description: 'Underwriter reviewing quotes, risk, and endorsements' },
    { name: 'CLAIMS_OFFICER', description: 'Claims officer reviewing evidence and assessing claims' },
    { name: 'FINANCE_OFFICER', description: 'Finance officer managing settlements and sandbox payouts' },
    { name: 'ADMIN', description: 'Platform administrator with governance permissions' },
  ];

  const roles: Record<string, string> = {};
  for (const r of roleDefs) {
    const role = await prisma.role.upsert({
      where: { name: r.name },
      update: { description: r.description },
      create: r,
    });
    roles[r.name] = role.id;
  }

  const permCodes = [
    'quotes:create',
    'quotes:review',
    'policies:read',
    'policies:endorse',
    'claims:submit',
    'claims:approve',
    'settlements:payout',
    'admin:manage',
  ];
  for (const code of permCodes) {
    await prisma.permission.upsert({
      where: { code },
      update: {},
      create: { code, description: `Permission for ${code}` },
    });
  }

  // 2. Demo Users (Synthetic)
  const demoUsers = [
    { email: 'policyholder@insurecore.demo', firstName: 'Maya', lastName: 'Lin', role: 'POLICYHOLDER' as UserRoleType },
    { email: 'agent@insurecore.demo', firstName: 'Jordan', lastName: 'Vance', role: 'AGENT' as UserRoleType },
    { email: 'underwriter@insurecore.demo', firstName: 'Elena', lastName: 'Rostova', role: 'UNDERWRITER' as UserRoleType },
    { email: 'claims@insurecore.demo', firstName: 'Marcus', lastName: 'Cole', role: 'CLAIMS_OFFICER' as UserRoleType },
    { email: 'finance@insurecore.demo', firstName: 'Priya', lastName: 'Nair', role: 'FINANCE_OFFICER' as UserRoleType },
    { email: 'admin@insurecore.demo', firstName: 'Alex', lastName: 'Mercer', role: 'ADMIN' as UserRoleType },
  ];

  const users: Record<string, { id: string; email: string }> = {};
  for (const u of demoUsers) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { firstName: u.firstName, lastName: u.lastName, roleId: roles[u.role], isActive: true },
      create: {
        email: u.email,
        passwordHash,
        firstName: u.firstName,
        lastName: u.lastName,
        phone: '+1-555-0100',
        roleId: roles[u.role],
      },
    });
    users[u.role] = { id: user.id, email: user.email };
  }

  // 3. Customers (Synthetic)
  const primaryCustomer = await prisma.customer.upsert({
    where: { userId: users.POLICYHOLDER.id },
    update: { assignedAgentId: users.AGENT.id },
    create: {
      userId: users.POLICYHOLDER.id,
      assignedAgentId: users.AGENT.id,
      firstName: 'Maya',
      lastName: 'Lin',
      email: 'policyholder@insurecore.demo',
      phone: '+1-555-0142',
      city: 'Austin',
      state: 'TX',
      postalCode: '78701',
      kycStatus: 'VERIFIED_SANDBOX',
      riskProfile: 'STANDARD',
    },
  });

  const secondaryCustomer = await prisma.customer.create({
    data: {
      assignedAgentId: users.AGENT.id,
      firstName: 'Liam',
      lastName: 'OConnor',
      email: 'liam.oconnor@synthetic.demo',
      phone: '+1-555-0199',
      city: 'Seattle',
      state: 'WA',
      postalCode: '98101',
      kycStatus: 'VERIFIED_SANDBOX',
      riskProfile: 'LOW',
    },
  }).catch(async () => {
    const existing = await prisma.customer.findFirst({ where: { email: 'liam.oconnor@synthetic.demo' } });
    return existing!;
  });

  // 4. Rule Versions
  const rv1 = await prisma.ruleVersion.upsert({
    where: { versionTag: 'v2026.1.0' },
    update: { isActive: true },
    create: {
      versionTag: 'v2026.1.0',
      description: 'Standard 2026 actuarial rating & eligibility ruleset',
      isActive: true,
      createdBy: users.ADMIN.id,
    },
  });

  await prisma.ruleVersion.upsert({
    where: { versionTag: 'v2026.2.0' },
    update: { isActive: false },
    create: {
      versionTag: 'v2026.2.0',
      description: 'Q2 2026 staged rating ruleset (pending activation)',
      isActive: false,
      createdBy: users.ADMIN.id,
    },
  });

  // 5. Insurance Products, Coverages, Exclusions, Rules
  const productSeeds: Array<{
    code: string;
    name: string;
    type: ProductType;
    description: string;
    baseRateMinor: number;
    minCoverageMinor: number;
    maxCoverageMinor: number;
    coverages: Array<{ code: string; name: string; description: string; limitMinor: number; deductibleMinor: number; multiplier: string; isDefault: boolean }>;
    exclusions: Array<{ code: string; title: string; description: string; category: string }>;
  }> = [
    {
      code: 'HLT-PRIME',
      name: 'InsureCore Health Prime',
      type: 'HEALTH',
      description: 'Comprehensive medical, hospitalization, preventive care, and specialist coverage.',
      baseRateMinor: 48000,
      minCoverageMinor: 5000000,
      maxCoverageMinor: 100000000,
      coverages: [
        { code: 'HLT-ESS', name: 'Essential Care', description: 'In-patient & emergency hospital coverage', limitMinor: 10000000, deductibleMinor: 150000, multiplier: '1.0000', isDefault: true },
        { code: 'HLT-PLUS', name: 'Comprehensive Plus', description: 'Full medical, surgical & diagnostic coverage', limitMinor: 25000000, deductibleMinor: 100000, multiplier: '1.2500', isDefault: false },
      ],
      exclusions: [
        { code: 'HLT-EX1', title: 'Cosmetic Surgery', description: 'Elective cosmetic procedures not medically necessary', category: 'Cosmetic' },
        { code: 'HLT-EX2', title: 'Experimental Therapy', description: 'Unapproved investigational treatments', category: 'Experimental' },
      ],
    },
    {
      code: 'VEH-SHIELD',
      name: 'AutoShield Comprehensive',
      type: 'VEHICLE',
      description: 'Collision, comprehensive theft, third-party liability, and roadside assistance.',
      baseRateMinor: 36000,
      minCoverageMinor: 2500000,
      maxCoverageMinor: 50000000,
      coverages: [
        { code: 'VEH-STD', name: 'Standard Collision', description: 'Collision & third-party liability', limitMinor: 5000000, deductibleMinor: 50000, multiplier: '1.0000', isDefault: true },
        { code: 'VEH-PRO', name: 'Zero-Dep Comprehensive', description: 'Full replacement value & zero depreciation', limitMinor: 15000000, deductibleMinor: 25000, multiplier: '1.3500', isDefault: false },
      ],
      exclusions: [
        { code: 'VEH-EX1', title: 'Commercial Racing', description: 'Damage occurring during motorsport or track racing', category: 'Racing' },
        { code: 'VEH-EX2', title: 'Unlicensed Driver', description: 'Operation by a driver without a valid license', category: 'Licensing' },
      ],
    },
    {
      code: 'HOM-GUARD',
      name: 'HomeGuard Property',
      type: 'HOME',
      description: 'Dwelling structure, personal belongings, fire, weather, and personal liability.',
      baseRateMinor: 55000,
      minCoverageMinor: 10000000,
      maxCoverageMinor: 200000000,
      coverages: [
        { code: 'HOM-STD', name: 'Dwelling Standard', description: 'Structure & fire protection', limitMinor: 25000000, deductibleMinor: 200000, multiplier: '1.0000', isDefault: true },
        { code: 'HOM-ELT', name: 'Estate All-Risk', description: 'All-risk dwelling, contents & temporary housing', limitMinor: 50000000, deductibleMinor: 100000, multiplier: '1.3000', isDefault: false },
      ],
      exclusions: [
        { code: 'HOM-EX1', title: 'Intentional Damage', description: 'Deliberate property destruction by insured', category: 'Intentional' },
      ],
    },
    {
      code: 'LIF-SECURE',
      name: 'TermLife Secure',
      type: 'LIFE',
      description: 'Level-term life protection with accidental death and terminal illness rider.',
      baseRateMinor: 30000,
      minCoverageMinor: 10000000,
      maxCoverageMinor: 200000000,
      coverages: [
        { code: 'LIF-10', name: '10-Year Term', description: 'Guaranteed level term death benefit', limitMinor: 50000000, deductibleMinor: 0, multiplier: '1.0000', isDefault: true },
      ],
      exclusions: [
        { code: 'LIF-EX1', title: 'Material Misrepresentation', description: 'Undisclosed pre-existing fraud at inception', category: 'Fraud' },
      ],
    },
    {
      code: 'TRV-GLOBAL',
      name: 'GlobalTrek Travel',
      type: 'TRAVEL',
      description: 'Emergency overseas medical, trip cancellation, baggage loss, and evacuation.',
      baseRateMinor: 12000,
      minCoverageMinor: 1000000,
      maxCoverageMinor: 25000000,
      coverages: [
        { code: 'TRV-REG', name: 'Global Explorer', description: 'Worldwide medical & trip interruption', limitMinor: 5000000, deductibleMinor: 15000, multiplier: '1.0000', isDefault: true },
      ],
      exclusions: [
        { code: 'TRV-EX1', title: 'Unattended Baggage', description: 'Loss of items left unattended in public areas', category: 'Negligence' },
      ],
    },
  ];

  const createdProducts: Record<string, { id: string; coverageId: string }> = {};
  for (const p of productSeeds) {
    const prod = await prisma.insuranceProduct.upsert({
      where: { code: p.code },
      update: { name: p.name, baseRateMinor: p.baseRateMinor },
      create: {
        code: p.code,
        name: p.name,
        type: p.type,
        description: p.description,
        baseRateMinor: p.baseRateMinor,
        minCoverageMinor: p.minCoverageMinor,
        maxCoverageMinor: p.maxCoverageMinor,
      },
    });

    let firstCovId = '';
    for (const c of p.coverages) {
      const cov = await prisma.coverage.upsert({
        where: { productId_code: { productId: prod.id, code: c.code } },
        update: {},
        create: { productId: prod.id, ...c },
      });
      if (!firstCovId) firstCovId = cov.id;
    }

    for (const ex of p.exclusions) {
      await prisma.exclusion.upsert({
        where: { productId_code: { productId: prod.id, code: ex.code } },
        update: {},
        create: { productId: prod.id, ...ex },
      });
    }

    const existingElig = await prisma.eligibilityRule.findFirst({ where: { productId: prod.id } });
    if (!existingElig) {
      await prisma.eligibilityRule.create({
        data: {
          productId: prod.id,
          ruleVersionId: rv1.id,
          name: `${p.code} Standard Eligibility`,
          minApplicantAge: 18,
          maxApplicantAge: 80,
          maxCoverageMinor: p.maxCoverageMinor,
          minDeductibleMinor: 0,
          maxTermMonths: 60,
        },
      });
      await prisma.ratingRule.create({
        data: {
          productId: prod.id,
          ruleVersionId: rv1.id,
          name: `${p.code} Standard Rating`,
          minAge: 18,
          maxAge: 80,
          riskTier: 'STANDARD',
          factor: '1.0000',
        },
      });
    }

    createdProducts[p.code] = { id: prod.id, coverageId: firstCovId };
  }

  // 6. Seed Active Policies & Sample Claims if none exist
  const existingPolicies = await prisma.policy.count();
  if (existingPolicies === 0) {
    const now = new Date();
    const sixMonthsAgo = new Date(now);
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    const sixMonthsAhead = new Date(now);
    sixMonthsAhead.setMonth(sixMonthsAhead.getMonth() + 6);

    const healthPol = await prisma.policy.create({
      data: {
        policyNumber: 'POL-2026-HLT001',
        customerId: primaryCustomer.id,
        productId: createdProducts['HLT-PRIME'].id,
        status: 'ACTIVE',
        effectiveDate: sixMonthsAgo,
        expiryDate: sixMonthsAhead,
        currentVersion: 1,
        versions: {
          create: {
            versionNumber: 1,
            coverageId: createdProducts['HLT-PRIME'].coverageId,
            coverageAmountMinor: 10000000,
            deductibleMinor: 150000,
            premiumMinor: 92400,
            effectiveFrom: sixMonthsAgo,
            effectiveTo: sixMonthsAhead,
            changeReason: 'Initial seeded policy',
          },
        },
        insuredParties: {
          create: { fullName: 'Maya Lin', relationship: 'SELF', isPrimary: true },
        },
        premiums: {
          create: { amountMinor: 92400, dueDate: sixMonthsAgo, paidAt: sixMonthsAgo, status: 'PAID_SANDBOX' },
        },
      },
    });

    const vehPol = await prisma.policy.create({
      data: {
        policyNumber: 'POL-2026-VEH002',
        customerId: primaryCustomer.id,
        productId: createdProducts['VEH-SHIELD'].id,
        status: 'ACTIVE',
        effectiveDate: sixMonthsAgo,
        expiryDate: sixMonthsAhead,
        currentVersion: 1,
        versions: {
          create: {
            versionNumber: 1,
            coverageId: createdProducts['VEH-SHIELD'].coverageId,
            coverageAmountMinor: 5000000,
            deductibleMinor: 50000,
            premiumMinor: 58000,
            effectiveFrom: sixMonthsAgo,
            effectiveTo: sixMonthsAhead,
            changeReason: 'Initial seeded vehicle policy',
          },
        },
        insuredParties: {
          create: { fullName: 'Maya Lin', relationship: 'SELF', isPrimary: true },
        },
        premiums: {
          create: { amountMinor: 58000, dueDate: sixMonthsAgo, paidAt: sixMonthsAgo, status: 'PAID_SANDBOX' },
        },
      },
    });

    // Seed Quotes for Underwriter queue
    await prisma.quote.create({
      data: {
        quoteNumber: 'QTE-2026-HOM101',
        customerId: secondaryCustomer.id,
        productId: createdProducts['HOM-GUARD'].id,
        coverageId: createdProducts['HOM-GUARD'].coverageId,
        status: 'UNDER_REVIEW',
        effectiveDate: now,
        termMonths: 12,
        applicantAge: 38,
        riskTier: 'LOW',
        coverageAmountMinor: 25000000,
        deductibleMinor: 200000,
        premiumMinor: 118500,
        eligible: true,
        expiresAt: sixMonthsAhead,
      },
    });

    // Seed Claims
    const incidentRecent = new Date(now);
    incidentRecent.setDate(incidentRecent.getDate() - 10);

    await prisma.claim.create({
      data: {
        claimNumber: 'CLM-2026-0001',
        policyId: healthPol.id,
        customerId: primaryCustomer.id,
        status: 'ASSESSMENT',
        incidentDate: incidentRecent,
        category: 'Emergency Hospitalization',
        description: 'Outpatient emergency room visit and diagnostic imaging after minor fall.',
        claimedAmountMinor: 320000,
        deductibleAppliedMinor: 150000,
        completenessPassed: true,
        submittedAt: incidentRecent,
        assignments: {
          create: { officerId: users.CLAIMS_OFFICER.id, isActive: true },
        },
      },
    });

    const settledClaim = await prisma.claim.create({
      data: {
        claimNumber: 'CLM-2026-0002',
        policyId: vehPol.id,
        customerId: primaryCustomer.id,
        status: 'SETTLED',
        incidentDate: sixMonthsAgo,
        category: 'Windshield & Bumper Repair',
        description: 'Rear bumper replacement following parking lot impact.',
        claimedAmountMinor: 185000,
        approvedAmountMinor: 135000,
        deductibleAppliedMinor: 50000,
        completenessPassed: true,
        submittedAt: sixMonthsAgo,
        settledAt: now,
      },
    });

    const settlement = await prisma.settlement.create({
      data: {
        claimId: settledClaim.id,
        settlementRef: 'STL-2026-SEED01',
        amountMinor: 135000,
        status: 'COMPLETED',
        approvedById: users.FINANCE_OFFICER.id,
        idempotencyKey: 'seed-settlement-001',
        approvedAt: now,
        completedAt: now,
      },
    });

    await prisma.payment.create({
      data: {
        settlementId: settlement.id,
        providerRef: 'PAY-SBX-SEED01',
        amountMinor: 135000,
        status: 'RECONCILED',
        idempotencyKey: 'seed-payment-001',
      },
    });

    await prisma.notification.create({
      data: {
        userId: users.POLICYHOLDER.id,
        title: 'Claim CLM-2026-0002 Settled',
        message: 'Your claim settlement of $1,350.00 has been completed via sandbox payout.',
        type: 'SUCCESS',
        link: '/dashboard/claims',
      },
    });
  }

  console.log('InsureCore synthetic database seeded successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
