import { applyDecorators, HttpStatus, type Type } from "@nestjs/common";
import { ApiExtraModels, ApiResponse, getSchemaPath } from "@nestjs/swagger";

type Options = { status?: HttpStatus.OK | HttpStatus.CREATED; description?: string };

function envelope(model: Type, isArray: boolean, { status = HttpStatus.OK, description }: Options) {
  const item = { $ref: getSchemaPath(model) };
  return applyDecorators(
    ApiExtraModels(model),
    ApiResponse({
      status,
      description,
      schema: {
        type: "object",
        required: ["data"],
        properties: { data: isArray ? { type: "array", items: item } : item },
      },
    }),
  );
}

/**
 * Documents a success as `{ data: Model }`, matching DataEnvelopeInterceptor.
 * Use it instead of ApiOkResponse / ApiCreatedResponse: a contract test fails on any
 * 2xx documented another way.
 */
export const ApiDataResponse = (model: Type, options: Options = {}) => envelope(model, false, options);

/** Documents a list as `{ data: Model[] }`. */
export const ApiDataListResponse = (model: Type, options: Options = {}) => envelope(model, true, options);
