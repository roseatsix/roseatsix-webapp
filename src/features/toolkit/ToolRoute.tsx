import { Navigate, useParams } from 'react-router';
import { ConvertTool, CompressImageTool, ResizeImageTool } from './ImageTools';
import { HideDetailsTool, OcrTool, ShrinkZipTool } from './OtherTools';
import { CompressPdfTool, MergeTool, SplitTool, WatermarkTool } from './PdfTools';

const TOOLS: Record<string, () => React.ReactNode> = {
  mergePdf: MergeTool, splitPdf: SplitTool, compressPdf: CompressPdfTool, compressImage: CompressImageTool, resizeImage: ResizeImageTool,
  convert: ConvertTool, ocr: OcrTool, watermark: WatermarkTool, hideDetails: HideDetailsTool, shrinkZip: ShrinkZipTool
};

/** `/tools/t/:tool`: one document tool. */
export default function ToolRoute() {
  const { tool } = useParams();
  const T = tool ? TOOLS[tool] : undefined;
  return T ? <T key={tool} /> : <Navigate to="/tools" replace />;
}
