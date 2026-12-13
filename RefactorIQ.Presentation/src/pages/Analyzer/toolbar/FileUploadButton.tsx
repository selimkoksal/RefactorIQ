import { Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { testIds } from '../../../app/testIds';
import { Button, useToast } from '../../../components/ui';
import { formatNumber } from '../../../utils/format';
import { MAX_SOURCE_LENGTH } from '../analyzerModel';
import { normalizeExtensions, readSourceFile } from '../sourceFile';

export interface FileUploadButtonProps {
  /** Extensions the selected language accepts, e.g. [".cs"] (LanguageDto.fileExtensions). */
  extensions: ReadonlyArray<string>;
  disabled?: boolean;
  onLoaded: (code: string, fileName: string) => void;
}

/** "Upload" button: reads a source file in the browser and hands its text to the editor. */
export function FileUploadButton({ extensions, disabled = false, onLoaded }: FileUploadButtonProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isReading, setIsReading] = useState(false);
  const accepted = normalizeExtensions(extensions).join(', ');

  async function handleChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const input = event.target;
    const file = input.files?.[0];
    // Reset the input so choosing the same file again raises a change event.
    input.value = '';
    if (!file) {
      return;
    }
    setIsReading(true);
    const result = await readSourceFile(file, extensions);
    setIsReading(false);

    if (result.ok) {
      onLoaded(result.text, file.name);
    } else if (result.problem === 'wrongExtension') {
      toast.error(t('analyzer:upload.wrongExtension', { extensions: accepted }));
    } else if (result.problem === 'tooLarge') {
      toast.error(t('analyzer:upload.tooLarge', { limit: formatNumber(MAX_SOURCE_LENGTH) }));
    } else {
      toast.error(t('analyzer:upload.readFailed'));
    }
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        hidden
        accept={normalizeExtensions(extensions).join(',')}
        onChange={(event) => void handleChange(event)}
        data-testid={testIds.analyzer.fileUpload}
      />
      <Button
        icon={<Upload />}
        loading={isReading}
        disabled={disabled}
        title={t('analyzer:toolbar.uploadHint', { extensions: accepted })}
        onClick={() => inputRef.current?.click()}
        testId={testIds.analyzer.uploadButton}
      >
        {t('analyzer:toolbar.upload', { extensions: accepted })}
      </Button>
    </>
  );
}
