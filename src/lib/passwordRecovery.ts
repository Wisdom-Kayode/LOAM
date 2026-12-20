let recoveryOwner: string | undefined

export function rememberPasswordRecovery(owner: string) {
  recoveryOwner = owner
}

export function hasPasswordRecovery(owner: string) {
  return recoveryOwner === owner
}

export function clearPasswordRecovery() {
  recoveryOwner = undefined
}
