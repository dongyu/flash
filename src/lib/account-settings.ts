import * as Sentry from '@sentry/tanstackstart-react'
import { createServerFn } from '@tanstack/react-start'

import type {
  AccountProfile,
  ChangeMyPasswordInput,
  UpdateMyProfileInput,
} from '#/lib/account-settings-service'
import {
  changeMyPasswordPayloadSchema,
  updateMyProfilePayloadSchema,
} from '#/lib/user-validation'

export type { AccountProfile, ChangeMyPasswordInput, UpdateMyProfileInput }

export const updateMyProfileFn = createServerFn({ method: 'POST' })
  .validator((input: UpdateMyProfileInput): UpdateMyProfileInput => {
    return updateMyProfilePayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<AccountProfile> =>
    Sentry.startSpan({ name: 'account.updateProfile' }, async () => {
      const [{ getRequestHeaders }, { updateMyProfileWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/account-settings.server'),
        ])
      return updateMyProfileWithAuth(getRequestHeaders(), data)
    }),
  )

export const changeMyPasswordFn = createServerFn({ method: 'POST' })
  .validator((input: ChangeMyPasswordInput): ChangeMyPasswordInput => {
    return changeMyPasswordPayloadSchema.parse(input)
  })
  .handler(async ({ data }): Promise<{ status: true }> =>
    Sentry.startSpan({ name: 'account.changePassword' }, async () => {
      const [{ getRequestHeaders }, { changeMyPasswordWithAuth }] =
        await Promise.all([
          import('@tanstack/react-start/server'),
          import('#/lib/account-settings.server'),
        ])
      return changeMyPasswordWithAuth(getRequestHeaders(), data)
    }),
  )
