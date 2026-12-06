import { prisma } from '../../config/database';
import { logger } from '../../common/utils/logger';

// ============================================================================
// DEFAULT KANBAN STAGES — Stage 6
//
// Seeds the roofing job lifecycle stages per tenant (idempotent).
// Called during automation bootstrap.
// ============================================================================

const DEFAULT_STAGES = [
    { name: 'Inspection', slug: 'inspection', color: '#0EA5E9', icon: 'search', order: 1 },
    { name: 'Estimate', slug: 'estimate', color: '#3B82F6', icon: 'file-text', order: 2 },
    { name: 'Insurance', slug: 'insurance', color: '#A855F7', icon: 'shield', order: 3 },
    { name: 'Permit', slug: 'permit', color: '#F59E0B', icon: 'clipboard-check', order: 4 },
    { name: 'Production', slug: 'production', color: '#22C55E', icon: 'hard-hat', order: 5 },
    { name: 'Quality Check', slug: 'quality-check', color: '#EC4899', icon: 'badge-check', order: 6 },
    { name: 'Completed', slug: 'completed', color: '#059669', icon: 'check-circle', order: 7, isCompleted: true },
    { name: 'Invoiced', slug: 'invoiced', color: '#2563EB', icon: 'receipt', order: 8 },
];

export async function seedProjectStages(): Promise<void> {
    try {
        const tenants = await prisma.tenant.findMany({ select: { id: true } });

        for (const tenant of tenants) {
            for (const stage of DEFAULT_STAGES) {
                await prisma.projectStage.upsert({
                    where: {
                        tenantId_slug: {
                            tenantId: tenant.id,
                            slug: stage.slug,
                        },
                    },
                    create: {
                        tenantId: tenant.id,
                        name: stage.name,
                        slug: stage.slug,
                        color: stage.color,
                        icon: stage.icon,
                        order: stage.order,
                        isDefault: stage.slug === 'inspection',
                        isCompleted: stage.isCompleted || false,
                    },
                    update: {
                        name: stage.name,
                        color: stage.color,
                        icon: stage.icon,
                        order: stage.order,
                        isDefault: stage.slug === 'inspection',
                        isCompleted: stage.isCompleted || false,
                    },
                });
            }

            logger.info('[StageSeeder] Default Kanban stages seeded', { tenantId: tenant.id });
        }
    } catch (err: any) {
        logger.error('[StageSeeder] Failed to seed stages', { err: err.message });
    }
}
