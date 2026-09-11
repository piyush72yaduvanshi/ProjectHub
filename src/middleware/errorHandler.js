export const errorHandler = (error, request, reply) => {
  request.log.error(error);

  const statusCode = error.statusCode || 500;
  const message = statusCode === 500 ? 'Internal Server Error' : error.message;

  reply.status(statusCode).send({
    success: false,
    code: error.code || 'ERROR',
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: error.stack }),
  });
};