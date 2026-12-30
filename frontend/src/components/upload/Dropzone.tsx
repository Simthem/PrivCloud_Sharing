import "@mantine/dropzone/styles.css";
import { Group, Text } from "@mantine/core";
import { createStyles } from "@mantine/emotion";
import {
  Dropzone as MantineDropzone,
  type FileWithPath,
} from "@mantine/dropzone";
import { ForwardedRef, useRef } from "react";
import { TbCloudUpload } from "react-icons/tb";
import { FormattedMessage } from "react-intl";
import useTranslate from "../../hooks/useTranslate.hook";
import { FileUpload } from "../../types/File.type";
import { getFilesFromDropEvent } from "../../utils/dropzoneFiles.util";
import { byteToHumanSizeString } from "../../utils/fileSize.util";
import { attachUploadRelativePath } from "../../utils/uploadPath.util";
import toast from "../../utils/toast.util";

const useStyles = createStyles((theme) => ({
  wrapper: {
    position: "relative",
    marginBottom: 30,
  },

  dropzone: {
    borderWidth: 1,
    paddingBottom: 50,
  },

  icon: {
    color:
      theme.other.colorScheme === "dark"
        ? theme.colors.dark[3]
        : theme.colors.gray[4],
  },

  control: {
    position: "absolute",
    bottom: -20,
  },
}));

const Dropzone = ({
  title,
  isUploading,
  maxShareSize,
  existingFilesSize = 0,
  onFilesChanged,
}: {
  title?: string;
  isUploading: boolean;
  maxShareSize: number;
  existingFilesSize?: number;
  onFilesChanged: (_files: FileUpload[]) => void;
}) => {
  const t = useTranslate();

  const { classes } = useStyles();
  const openRef = useRef<() => void>(null);
  return (
    <div className={classes.wrapper}>
      <MantineDropzone
        onReject={(e) => {
          toast.error(e[0].errors[0].message);
        }}
        disabled={isUploading}
        openRef={openRef as ForwardedRef<() => void>}
        getFilesFromEvent={getFilesFromDropEvent}
        // Chromium blocks /run in showOpenFilePicker, which is where Flatpak puts files.
        useFsAccessApi={false}
        onDrop={(files: FileWithPath[]) => {
          const fileSizeSum = files.reduce((n, { size }) => n + size, 0);
          const isUnlimited = maxShareSize >= Number.MAX_SAFE_INTEGER;

          if (!isUnlimited && existingFilesSize + fileSizeSum > maxShareSize) {
            toast.error(
              t("upload.dropzone.notify.file-too-big", {
                maxSize: byteToHumanSizeString(maxShareSize),
              }),
            );
          } else {
            onFilesChanged(
              files.map((newFile) =>
                attachUploadRelativePath(
                  Object.assign(newFile, { uploadingProgress: 0 }),
                ),
              ),
            );
          }
        }}
        className={classes.dropzone}
        radius="md"
      >
        <div style={{ pointerEvents: "none" }}>
          <Group justify="center">
            <TbCloudUpload size={50} />
          </Group>
          <Text ta="center" fw={700} size="lg" mt="xl">
            {title || <FormattedMessage id="upload.dropzone.title" />}
          </Text>
          <Text ta="center" size="sm" mt="xs" c="dimmed">
            {maxShareSize >= Number.MAX_SAFE_INTEGER ? (
              <FormattedMessage id="upload.dropzone.description.unlimited" />
            ) : (
              <FormattedMessage
                id="upload.dropzone.description"
                values={{ maxSize: byteToHumanSizeString(maxShareSize) }}
              />
            )}
          </Text>
        </div>
      </MantineDropzone>
    </div>
  );
};
export default Dropzone;
