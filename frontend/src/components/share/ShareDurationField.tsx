import {
  Checkbox,
  Grid,
  NumberInput,
  Select,
  Stack,
  Text,
} from "@mantine/core";
import type { GetInputPropsReturnType } from "@mantine/form";
import { ManipulateType } from "dayjs";
import useTranslate from "../../hooks/useTranslate.hook";
import dayjs from "../../utils/dayjs";

export type ShareDurationValues = {
  maxDurationNum: number | "";
  maxDurationUnit: string;
  maxDurationNever: boolean;
};

export type ShareDurationLimit = {
  allowNever: boolean;
  allowYears: boolean;
  max: { value: number; unit: string } | null;
};

type DurationForm = {
  values: ShareDurationValues;
  getInputProps: (
    _path: keyof ShareDurationValues,
    _options?: { type: "checkbox" },
  ) => GetInputPropsReturnType;
};

/** The owner types the lifetime: nothing is prefilled for a new link. */
export const shareDurationDefaults = (
  current: string | null | undefined,
): ShareDurationValues => {
  const match = current?.match(/^(\d+)-(\w+)$/);
  return {
    maxDurationNum: match ? Number(match[1]) : "",
    maxDurationUnit: match ? `-${match[2]}` : "-days",
    maxDurationNever: current === "never",
  };
};

export const shareDurationValue = (
  values: ShareDurationValues,
  limit: ShareDurationLimit,
) =>
  limit.allowNever && values.maxDurationNever
    ? "never"
    : `${values.maxDurationNum}${values.maxDurationUnit}`;

/** The lifetime the files would get, checked against the owner's limit. */
export const shareDurationError = (
  values: ShareDurationValues,
  limit: ShareDurationLimit,
  t: (_id: string, _values?: Record<string, string>) => string,
) => {
  if (limit.allowNever && values.maxDurationNever) return null;
  if (!values.maxDurationNum || values.maxDurationNum < 1)
    return t("common.error.field-required");
  if (!limit.max) return null;
  const chosen = dayjs().add(
    values.maxDurationNum,
    values.maxDurationUnit.slice(1) as ManipulateType,
  );
  const unit = limit.max.unit as ManipulateType;
  if (!chosen.isAfter(dayjs().add(limit.max.value, unit))) return null;
  return t("upload.modal.expires.error.too-long", {
    max: dayjs.duration(limit.max.value, unit).humanize(),
  });
};

const UNITS = ["minutes", "hours", "days", "weeks", "months", "years"] as const;

const ShareDurationField = ({
  form,
  limit,
  description,
}: {
  form: DurationForm;
  limit: ShareDurationLimit;
  description?: string;
}) => {
  const t = useTranslate();
  const never = limit.allowNever && form.values.maxDurationNever;
  const one = form.values.maxDurationNum == 1;

  return (
    <Stack gap={4}>
      <Text size="sm" fw={500}>
        {t("account.reverseShares.modal.max-duration.label")}
      </Text>
      <Text size="xs" c="dimmed">
        {description ??
          t("account.reverseShares.modal.max-duration.description")}
      </Text>
      <Grid align="flex-end">
        <Grid.Col span={{ base: 12, xs: 6 }}>
          <NumberInput
            withAsterisk
            placeholder={t(
              "account.reverseShares.modal.max-duration.placeholder",
            )}
            min={1}
            max={99999}
            decimalScale={0}
            variant="filled"
            disabled={never}
            {...form.getInputProps("maxDurationNum")}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, xs: 6 }}>
          <Select
            disabled={never}
            {...form.getInputProps("maxDurationUnit")}
            data={UNITS.filter(
              (unit) => unit !== "years" || limit.allowYears,
            ).map((unit) => ({
              value: `-${unit}`,
              label: t(
                `upload.modal.expires.${unit.slice(0, -1)}-${one ? "singular" : "plural"}`,
              ),
            }))}
          />
        </Grid.Col>
      </Grid>
      {limit.allowNever && (
        <Checkbox
          mt="xs"
          label={t("upload.modal.expires.never-long")}
          {...form.getInputProps("maxDurationNever", { type: "checkbox" })}
        />
      )}
    </Stack>
  );
};

export default ShareDurationField;
