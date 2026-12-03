// Stored secrets never leave the server: the page only learns they are set.
export const withoutObscuredValues = <
  T extends { obscured?: boolean; value?: unknown },
>(
  variables: T[],
) =>
  variables.map((variable) =>
    variable.obscured
      ? { ...variable, value: "", defaultValue: "", isSet: !!variable.value }
      : variable,
  );
