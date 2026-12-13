package com.financetracker.ai.config;

import com.financetracker.ai.dto.ApiResponse;
import org.springframework.core.MethodParameter;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;

/**
 * Enforces the canonical ApiResponse envelope across all @RestController responses
 * under /api/v1/** and /, while leaving 204/empty bodies, binary resources, and legacy
 * /assistant/ask JSON flat contract untouched.
 */
@RestControllerAdvice(annotations = RestController.class)
public class ApiResponseAdvice implements ResponseBodyAdvice<Object> {

    @Override
    public boolean supports(MethodParameter returnType, Class<? extends HttpMessageConverter<?>> converterType) {
        return true;
    }

    @Override
    public Object beforeBodyWrite(
            Object body,
            MethodParameter returnType,
            MediaType selectedContentType,
            Class<? extends HttpMessageConverter<?>> selectedConverterType,
            ServerHttpRequest request,
            ServerHttpResponse response) {
        String path = request.getURI().getPath();
        if (path != null && !path.startsWith("/api/v1") && !"/".equals(path)) {
            return body;
        }
        if (body == null || body instanceof ApiResponse<?> || body instanceof Resource
                || body instanceof byte[]) {
            return body;
        }
        if (body instanceof String) {
            return body;
        }
        return ApiResponse.ok(body);
    }
}
