// Standardized success response shape, so every endpoint returns
// { success, message, data } instead of ad-hoc JSON per controller.
class ApiResponse {
  constructor(statusCode, data = null, message = 'Success') {
    this.statusCode = statusCode;
    this.success = statusCode < 400;
    this.message = message;
    this.data = data;
  }
}

export default ApiResponse;
