import winston from 'winston';
import path from 'path';
import { config } from '../../config';
import { redactLogValue, redactText } from './redact';

const { combine, timestamp, printf, colorize, errors } = winston.format;

// Keep personal data (emails, phone numbers, names) out of every log line.
const redactPii = winston.format((info) => {
  for (const key of Object.keys(info)) {
    if (key === 'level' || key === 'stack') continue;
    (info as Record<string, unknown>)[key] = redactLogValue((info as Record<string, unknown>)[key]);
  }
  if (typeof info.message === 'string') info.message = redactText(info.message);
  return info;
});

// Custom log format
const logFormat = printf(({ level, message, timestamp, stack, ...metadata }) => {
  let log = `${timestamp} [${level}]: ${message}`;
  
  if (Object.keys(metadata).length > 0) {
    log += ` ${JSON.stringify(metadata)}`;
  }
  
  if (stack) {
    log += `\n${stack}`;
  }
  
  return log;
});

// Create transports array
const transports: winston.transport[] = [
  new winston.transports.Console({
    format: combine(
      colorize(),
      timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
      errors({ stack: true }),
      logFormat
    ),
  }),
];

// Add file transport in production
if (config.app.isProduction) {
  transports.push(
    new winston.transports.File({
      filename: path.join(config.logging.filePath, 'error.log'),
      level: 'error',
      format: combine(
        timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        errors({ stack: true }),
        logFormat
      ),
    }),
    new winston.transports.File({
      filename: path.join(config.logging.filePath, 'combined.log'),
      format: combine(
        timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        errors({ stack: true }),
        logFormat
      ),
    })
  );
}

export const logger = winston.createLogger({
  level: config.logging.level,
  format: redactPii(),
  transports,
  exitOnError: false,
});

// Stream for Morgan
export const morganStream = {
  write: (message: string) => {
    logger.http(message.trim());
  },
};