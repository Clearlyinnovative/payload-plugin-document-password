// L-3 (round 2): trustedOrigins is required at the type level.
import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'

// @ts-expect-error trustedOrigins is required
documentPasswordPlugin({ collections: ['pages'] })

documentPasswordPlugin({ collections: ['pages'], trustedOrigins: ['https://your.app'] })
