import { describe, it, expect, beforeEach } from 'vitest';
import { NodeSpecificValidators, NodeValidationContext } from '@/services/node-specific-validators';
import { ValidationError, ValidationWarning } from '@/services/config-validator';

describe('NodeSpecificValidators', () => {
  let context: NodeValidationContext;

  beforeEach(() => {
    context = {
      config: {},
      errors: [],
      warnings: [],
      suggestions: [],
      autofix: {}
    };
  });

  describe('validateSlack', () => {
    describe('message send operation', () => {
      beforeEach(() => {
        context.config = {
          resource: 'message',
          operation: 'send'
        };
      });

      it('should require channel for sending messages', () => {
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.errors).toHaveLength(2); // channel and text errors
        expect(context.errors[0]).toMatchObject({
          type: 'missing_required',
          property: 'channel',
          message: 'Channel is required to send a message'
        });
      });

      it('should accept channelId as alternative to channel', () => {
        context.config.channelId = 'C1234567890';
        context.config.text = 'Hello';
        
        NodeSpecificValidators.validateSlack(context);
        
        const channelErrors = context.errors.filter(e => e.property === 'channel');
        expect(channelErrors).toHaveLength(0);
      });

      it('should require message content', () => {
        context.config.channel = '#general';
        
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'text',
          message: 'Message content is required - provide text, blocks, or attachments',
          fix: 'Add text field with your message content'
        });
      });

      it('should accept blocks as alternative to text', () => {
        context.config.channel = '#general';
        context.config.blocks = [{ type: 'section', text: { type: 'mrkdwn', text: 'Hello' } }];
        
        NodeSpecificValidators.validateSlack(context);
        
        const textErrors = context.errors.filter(e => e.property === 'text');
        expect(textErrors).toHaveLength(0);
      });

      it('should accept attachments as alternative to text', () => {
        context.config.channel = '#general';
        context.config.attachments = [{ text: 'Attachment text' }];
        
        NodeSpecificValidators.validateSlack(context);
        
        const textErrors = context.errors.filter(e => e.property === 'text');
        expect(textErrors).toHaveLength(0);
      });

      it('should warn about text exceeding character limit', () => {
        context.config.channel = '#general';
        context.config.text = 'a'.repeat(40001);
        
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.warnings).toContainEqual({
          type: 'inefficient',
          property: 'text',
          message: 'Message text exceeds Slack\'s 40,000 character limit',
          suggestion: 'Split into multiple messages or use a file upload'
        });
      });

      it('should warn about missing threadTs when replying to thread', () => {
        context.config.channel = '#general';
        context.config.text = 'Reply';
        context.config.replyToThread = true;
        
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.warnings).toContainEqual({
          type: 'missing_common',
          property: 'threadTs',
          message: 'Thread timestamp required when replying to thread',
          suggestion: 'Set threadTs to the timestamp of the thread parent message'
        });
      });

      it('should suggest linkNames for mentions', () => {
        context.config.channel = '#general';
        context.config.text = 'Hello @user';
        
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.suggestions).toContain('Set linkNames=true to convert @mentions to user links');
        expect(context.autofix.linkNames).toBe(true);
      });
    });

    describe('message update operation', () => {
      beforeEach(() => {
        context.config = {
          resource: 'message',
          operation: 'update'
        };
      });

      it('should require timestamp for updating messages', () => {
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'ts',
          message: 'Message timestamp (ts) is required to update a message',
          fix: 'Provide the timestamp of the message to update'
        });
      });

      it('should require channel for updating messages', () => {
        context.config.ts = '1234567890.123456';
        
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'channel',
          message: 'Channel is required to update a message',
          fix: 'Provide the channel where the message exists'
        });
      });
    });

    describe('message delete operation', () => {
      beforeEach(() => {
        context.config = {
          resource: 'message',
          operation: 'delete'
        };
      });

      it('should require timestamp for deleting messages', () => {
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'ts',
          message: 'Message timestamp (ts) is required to delete a message',
          fix: 'Provide the timestamp of the message to delete'
        });
      });

      it('should warn about permanent deletion', () => {
        context.config.ts = '1234567890.123456';
        context.config.channel = '#general';
        
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.warnings).toContainEqual({
          type: 'security',
          message: 'Message deletion is permanent and cannot be undone',
          suggestion: 'Consider archiving or updating the message instead if you need to preserve history'
        });
      });
    });

    describe('channel create operation', () => {
      beforeEach(() => {
        context.config = {
          resource: 'channel',
          operation: 'create'
        };
      });

      it('should require channel name', () => {
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'name',
          message: 'Channel name is required',
          fix: 'Provide a channel name (lowercase, no spaces, 1-80 characters)'
        });
      });

      it('should validate channel name format', () => {
        context.config.name = 'Test Channel';
        
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'name',
          message: 'Channel names cannot contain spaces',
          fix: 'Use hyphens or underscores instead of spaces'
        });
      });

      it('should require lowercase channel names', () => {
        context.config.name = 'TestChannel';
        
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'name',
          message: 'Channel names must be lowercase',
          fix: 'Convert the channel name to lowercase'
        });
      });

      it('should validate channel name length', () => {
        context.config.name = 'a'.repeat(81);
        
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'name',
          message: 'Channel name exceeds 80 character limit',
          fix: 'Shorten the channel name'
        });
      });
    });

    describe('user operations', () => {
      it('should require user identifier for get operation', () => {
        context.config = {
          resource: 'user',
          operation: 'get'
        };
        
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'user',
          message: 'User identifier required - use email, user ID, or username',
          fix: 'Set user to an email like "john@example.com" or user ID like "U1234567890"'
        });
      });
    });

    describe('error handling', () => {
      it('should suggest error handling for Slack operations', () => {
        context.config = {
          resource: 'message',
          operation: 'send',
          channel: '#general',
          text: 'Hello'
        };
        
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          property: 'errorHandling',
          message: 'Slack API can have rate limits and transient failures',
          suggestion: 'Add onError: "continueRegularOutput" with retryOnFail for resilience'
        });
        
        expect(context.autofix).toMatchObject({
          onError: 'continueRegularOutput',
          retryOnFail: true,
          maxTries: 2,
          waitBetweenTries: 3000
        });
      });

      it('should warn about deprecated continueOnFail', () => {
        context.config = {
          resource: 'message',
          operation: 'send',
          channel: '#general',
          text: 'Hello',
          continueOnFail: true
        };
        
        NodeSpecificValidators.validateSlack(context);
        
        expect(context.warnings).toContainEqual({
          type: 'deprecated',
          property: 'continueOnFail',
          message: 'continueOnFail is deprecated. Use onError instead',
          suggestion: 'Replace with onError: "continueRegularOutput"'
        });
      });
    });
  });

  describe('validateGoogleSheets', () => {
    describe('common validations', () => {
      it('should not flag sheetId or range for read operation (sheetId comes from credentials, range is optional)', () => {
        context.config = {
          operation: 'read'
        };

        NodeSpecificValidators.validateGoogleSheets(context);

        // sheetId is provided by credentials, not configuration — so it must NOT be flagged
        const sheetIdErrors = context.errors.filter(e => e.property === 'sheetId');
        expect(sheetIdErrors).toHaveLength(0);
        // Range is optional for read: v4+ reads the whole sheet via the sheetName resourceLocator
        const rangeErrors = context.errors.filter(e => e.property === 'range');
        expect(rangeErrors).toHaveLength(0);
      });

      it('should accept documentId as alternative to sheetId', () => {
        context.config = {
          operation: 'read',
          documentId: '1234567890',
          range: 'Sheet1!A:B'
        };
        
        NodeSpecificValidators.validateGoogleSheets(context);
        
        const sheetIdErrors = context.errors.filter(e => e.property === 'sheetId');
        expect(sheetIdErrors).toHaveLength(0);
      });
    });

    describe('append operation', () => {
      beforeEach(() => {
        context.config = {
          operation: 'append',
          sheetId: '1234567890'
        };
      });

      it('should require range or columns for append', () => {
        NodeSpecificValidators.validateGoogleSheets(context);

        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'range',
          message: 'Range or columns mapping is required for append operation',
          fix: 'Specify range like "Sheet1!A:B" OR use columns with mappingMode'
        });
      });

      it('should suggest valueInputMode', () => {
        context.config.range = 'Sheet1!A:B';
        
        NodeSpecificValidators.validateGoogleSheets(context);
        
        expect(context.warnings).toContainEqual({
          type: 'missing_common',
          property: 'options.valueInputMode',
          message: 'Consider setting valueInputMode for proper data formatting',
          suggestion: 'Use "USER_ENTERED" to parse formulas and dates, or "RAW" for literal values'
        });
        
        expect(context.autofix.options).toMatchObject({
          valueInputMode: 'USER_ENTERED'
        });
      });
    });

    describe('read operation', () => {
      beforeEach(() => {
        context.config = {
          operation: 'read',
          sheetId: '1234567890'
        };
      });

      it('should not require range for read (whole-sheet read via resourceLocator is valid)', () => {
        NodeSpecificValidators.validateGoogleSheets(context);

        const rangeErrors = context.errors.filter(e => e.property === 'range');
        expect(rangeErrors).toHaveLength(0);
      });

      it('should not require range for read when a columns object is present either', () => {
        context.config.columns = {
          mappingMode: 'defineBelow',
          value: { Email: '={{ $json.email }}' },
          matchingColumns: ['Email']
        };

        NodeSpecificValidators.validateGoogleSheets(context);

        const rangeErrors = context.errors.filter(e => e.property === 'range');
        expect(rangeErrors).toHaveLength(0);
      });

      it('should suggest data structure option', () => {
        context.config.range = 'Sheet1!A:B';

        NodeSpecificValidators.validateGoogleSheets(context);

        expect(context.suggestions).toContain('Consider setting options.dataStructure to "object" for easier data manipulation');
      });
    });

    describe('update operation', () => {
      beforeEach(() => {
        context.config = {
          operation: 'update',
          sheetId: '1234567890'
        };
      });

      it('should require range or columns for update', () => {
        NodeSpecificValidators.validateGoogleSheets(context);

        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'range',
          message: 'Range or columns mapping is required for update operation',
          fix: 'Specify range like "Sheet1!A1:B10" OR use columns with mappingMode (e.g. defineBelow)'
        });
      });

      it('should require values or columns for update', () => {
        context.config.range = 'Sheet1!A1:B10';

        NodeSpecificValidators.validateGoogleSheets(context);

        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'values',
          message: 'Values or columns mapping is required for update operation',
          fix: 'Provide data via values/rawData OR use columns.value with defineBelow mapping'
        });
      });

      it('should accept rawData as alternative to values', () => {
        context.config.range = 'Sheet1!A1:B10';
        context.config.rawData = [[1, 2], [3, 4]];

        NodeSpecificValidators.validateGoogleSheets(context);

        const valuesErrors = context.errors.filter(e => e.property === 'values');
        expect(valuesErrors).toHaveLength(0);
      });

      it('should accept columns resourceMapper as alternative to range + values (v4+ defineBelow)', () => {
        context.config.columns = {
          mappingMode: 'defineBelow',
          value: {
            Email: '={{ $json.email }}',
            Status: 'active'
          },
          matchingColumns: ['Email']
        };

        NodeSpecificValidators.validateGoogleSheets(context);

        const rangeErrors = context.errors.filter(e => e.property === 'range');
        const valuesErrors = context.errors.filter(e => e.property === 'values');
        expect(rangeErrors).toHaveLength(0);
        expect(valuesErrors).toHaveLength(0);
      });
    });

    describe('delete operation', () => {
      beforeEach(() => {
        context.config = {
          operation: 'delete',
          sheetId: '1234567890'
        };
      });

      it('should require toDelete specification', () => {
        NodeSpecificValidators.validateGoogleSheets(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'toDelete',
          message: 'Specify what to delete (rows or columns)',
          fix: 'Set toDelete to "rows" or "columns"'
        });
      });

      it('should require startIndex for row deletion', () => {
        context.config.toDelete = 'rows';
        
        NodeSpecificValidators.validateGoogleSheets(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'startIndex',
          message: 'Start index is required when deleting rows',
          fix: 'Specify the starting row index (0-based)'
        });
      });

      it('should accept startIndex of 0', () => {
        context.config.toDelete = 'rows';
        context.config.startIndex = 0;
        
        NodeSpecificValidators.validateGoogleSheets(context);
        
        const startIndexErrors = context.errors.filter(e => e.property === 'startIndex');
        expect(startIndexErrors).toHaveLength(0);
      });

      it('should warn about permanent deletion', () => {
        context.config.toDelete = 'rows';
        context.config.startIndex = 0;
        
        NodeSpecificValidators.validateGoogleSheets(context);
        
        expect(context.warnings).toContainEqual({
          type: 'security',
          message: 'Deletion is permanent. Consider backing up data first',
          suggestion: 'Read the data before deletion to create a backup'
        });
      });
    });

    describe('range validation', () => {
      beforeEach(() => {
        context.config = {
          operation: 'read',
          sheetId: '1234567890'
        };
      });

      it('should suggest including sheet name in range', () => {
        context.config.range = 'A1:B10';
        
        NodeSpecificValidators.validateGoogleSheets(context);
        
        expect(context.warnings).toContainEqual({
          type: 'inefficient',
          property: 'range',
          message: 'Range should include sheet name for clarity',
          suggestion: 'Format: "SheetName!A1:B10" or "SheetName!A:B"'
        });
      });

      it('should validate sheet names with spaces', () => {
        context.config.range = 'Sheet Name!A1:B10';
        
        NodeSpecificValidators.validateGoogleSheets(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'range',
          message: 'Sheet names with spaces must be quoted',
          fix: 'Use single quotes around sheet name: \'Sheet Name\'!A1:B10'
        });
      });

      it('should accept quoted sheet names with spaces', () => {
        context.config.range = "'Sheet Name'!A1:B10";
        
        NodeSpecificValidators.validateGoogleSheets(context);
        
        const rangeErrors = context.errors.filter(e => e.property === 'range' && e.message.includes('quoted'));
        expect(rangeErrors).toHaveLength(0);
      });

      it('should validate A1 notation format', () => {
        // Use an invalid range that doesn't match the A1 pattern
        context.config.range = 'Sheet1!123ABC';
        
        NodeSpecificValidators.validateGoogleSheets(context);
        
        expect(context.warnings).toContainEqual({
          type: 'inefficient',
          property: 'range',
          message: 'Range may not be in valid A1 notation',
          suggestion: 'Examples: "Sheet1!A1:B10", "Sheet1!A:B", "Sheet1!1:10"'
        });
      });
    });
  });

  describe('validateOpenAI', () => {
    describe('chat create operation', () => {
      beforeEach(() => {
        context.config = {
          resource: 'chat',
          operation: 'create'
        };
      });

      it('should require model selection', () => {
        NodeSpecificValidators.validateOpenAI(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'model',
          message: 'Model selection is required',
          fix: 'Choose a model like "gpt-4", "gpt-3.5-turbo", etc.'
        });
      });

      it('should warn about deprecated models', () => {
        context.config.model = 'text-davinci-003';
        context.config.messages = [{ role: 'user', content: 'Hello' }];
        
        NodeSpecificValidators.validateOpenAI(context);
        
        expect(context.warnings).toContainEqual({
          type: 'deprecated',
          property: 'model',
          message: 'Model text-davinci-003 is deprecated',
          suggestion: 'Use "gpt-3.5-turbo" or "gpt-4" instead'
        });
      });

      it('should require messages or prompt', () => {
        context.config.model = 'gpt-4';
        
        NodeSpecificValidators.validateOpenAI(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'messages',
          message: 'Messages or prompt required for chat completion',
          fix: 'Add messages array or use the prompt field'
        });
      });

      it('should accept prompt as alternative to messages', () => {
        context.config.model = 'gpt-4';
        context.config.prompt = 'Hello AI';
        
        NodeSpecificValidators.validateOpenAI(context);
        
        const messageErrors = context.errors.filter(e => e.property === 'messages');
        expect(messageErrors).toHaveLength(0);
      });

      it('should warn about high token limits', () => {
        context.config.model = 'gpt-4';
        context.config.messages = [{ role: 'user', content: 'Hello' }];
        context.config.maxTokens = 5000;
        
        NodeSpecificValidators.validateOpenAI(context);
        
        expect(context.warnings).toContainEqual({
          type: 'inefficient',
          property: 'maxTokens',
          message: 'High token limit may increase costs significantly',
          suggestion: 'Consider if you really need more than 4000 tokens'
        });
      });

      it('should validate temperature range', () => {
        context.config.model = 'gpt-4';
        context.config.messages = [{ role: 'user', content: 'Hello' }];
        context.config.temperature = 2.5;
        
        NodeSpecificValidators.validateOpenAI(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'temperature',
          message: 'Temperature must be between 0 and 2',
          fix: 'Set temperature between 0 (deterministic) and 2 (creative)'
        });
      });
    });

    describe('error handling', () => {
      it('should suggest error handling for AI API calls', () => {
        context.config = {
          resource: 'chat',
          operation: 'create',
          model: 'gpt-4',
          messages: [{ role: 'user', content: 'Hello' }]
        };
        
        NodeSpecificValidators.validateOpenAI(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          property: 'errorHandling',
          message: 'AI APIs have rate limits and can return errors',
          suggestion: 'Add onError: "continueRegularOutput" with retryOnFail and longer wait times'
        });
        
        expect(context.autofix).toMatchObject({
          onError: 'continueRegularOutput',
          retryOnFail: true,
          maxTries: 3,
          waitBetweenTries: 5000,
          alwaysOutputData: true
        });
      });

      it('should warn about deprecated continueOnFail', () => {
        context.config = {
          resource: 'chat',
          operation: 'create',
          model: 'gpt-4',
          messages: [{ role: 'user', content: 'Hello' }],
          continueOnFail: true
        };
        
        NodeSpecificValidators.validateOpenAI(context);
        
        expect(context.warnings).toContainEqual({
          type: 'deprecated',
          property: 'continueOnFail',
          message: 'continueOnFail is deprecated. Use onError instead',
          suggestion: 'Replace with onError: "continueRegularOutput"'
        });
      });
    });
  });

  describe('validateMongoDB', () => {
    describe('common validations', () => {
      it('should require collection name', () => {
        context.config = {
          operation: 'find'
        };
        
        NodeSpecificValidators.validateMongoDB(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'collection',
          message: 'Collection name is required',
          fix: 'Specify the MongoDB collection to work with'
        });
      });
    });

    describe('find operation', () => {
      beforeEach(() => {
        context.config = {
          operation: 'find',
          collection: 'users'
        };
      });

      it('should validate query JSON', () => {
        context.config.query = '{ invalid json';
        
        NodeSpecificValidators.validateMongoDB(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'query',
          message: 'Query must be valid JSON',
          fix: 'Ensure query is valid JSON like: {"name": "John"}'
        });
      });

      it('should accept valid JSON query', () => {
        context.config.query = '{"name": "John"}';
        
        NodeSpecificValidators.validateMongoDB(context);
        
        const queryErrors = context.errors.filter(e => e.property === 'query');
        expect(queryErrors).toHaveLength(0);
      });
    });

    describe('insert operation', () => {
      beforeEach(() => {
        context.config = {
          operation: 'insert',
          collection: 'users'
        };
      });

      it('should require document data', () => {
        NodeSpecificValidators.validateMongoDB(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'fields',
          message: 'Document data is required for insert',
          fix: 'Provide the data to insert'
        });
      });

      it('should accept documents as alternative to fields', () => {
        context.config.documents = [{ name: 'John' }];
        
        NodeSpecificValidators.validateMongoDB(context);
        
        const fieldsErrors = context.errors.filter(e => e.property === 'fields');
        expect(fieldsErrors).toHaveLength(0);
      });
    });

    describe('update operation', () => {
      beforeEach(() => {
        context.config = {
          operation: 'update',
          collection: 'users'
        };
      });

      it('should warn about update without query', () => {
        NodeSpecificValidators.validateMongoDB(context);
        
        expect(context.warnings).toContainEqual({
          type: 'security',
          message: 'Update without query will affect all documents',
          suggestion: 'Add a query to target specific documents'
        });
      });
    });

    describe('delete operation', () => {
      beforeEach(() => {
        context.config = {
          operation: 'delete',
          collection: 'users'
        };
      });

      it('should error on delete without query', () => {
        NodeSpecificValidators.validateMongoDB(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'query',
          message: 'Delete without query would remove all documents - this is a critical security issue',
          fix: 'Add a query to specify which documents to delete'
        });
      });

      it('should error on delete with empty query', () => {
        context.config.query = '{}';
        
        NodeSpecificValidators.validateMongoDB(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'query',
          message: 'Delete without query would remove all documents - this is a critical security issue',
          fix: 'Add a query to specify which documents to delete'
        });
      });
    });

    describe('error handling', () => {
      it('should suggest error handling for find operations', () => {
        context.config = {
          operation: 'find',
          collection: 'users'
        };
        
        NodeSpecificValidators.validateMongoDB(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          property: 'errorHandling',
          message: 'MongoDB queries can fail due to connection issues',
          suggestion: 'Add onError: "continueRegularOutput" with retryOnFail'
        });
        
        expect(context.autofix).toMatchObject({
          onError: 'continueRegularOutput',
          retryOnFail: true,
          maxTries: 3
        });
      });

      it('should suggest different error handling for write operations', () => {
        context.config = {
          operation: 'insert',
          collection: 'users',
          fields: { name: 'John' }
        };
        
        NodeSpecificValidators.validateMongoDB(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          property: 'errorHandling',
          message: 'MongoDB write operations should handle errors carefully',
          suggestion: 'Add onError: "continueErrorOutput" to handle write failures separately'
        });
        
        expect(context.autofix).toMatchObject({
          onError: 'continueErrorOutput',
          retryOnFail: true,
          maxTries: 2,
          waitBetweenTries: 1000
        });
      });

      it('should warn about deprecated continueOnFail', () => {
        context.config = {
          operation: 'find',
          collection: 'users',
          continueOnFail: true
        };
        
        NodeSpecificValidators.validateMongoDB(context);
        
        expect(context.warnings).toContainEqual({
          type: 'deprecated',
          property: 'continueOnFail',
          message: 'continueOnFail is deprecated. Use onError instead',
          suggestion: 'Replace with onError: "continueRegularOutput" or "continueErrorOutput"'
        });
      });
    });
  });

  describe('validatePostgres', () => {
    describe('insert operation', () => {
      beforeEach(() => {
        context.config = {
          operation: 'insert'
        };
      });

      it('should require table name', () => {
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'table',
          message: 'Table name is required for insert operation',
          fix: 'Specify the table to insert data into'
        });
      });

      it('should warn about missing columns', () => {
        context.config.table = 'users';
        
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.warnings).toContainEqual({
          type: 'missing_common',
          property: 'columns',
          message: 'No columns specified for insert',
          suggestion: 'Define which columns to insert data into'
        });
      });

      it('should not warn if dataMode is set', () => {
        context.config.table = 'users';
        context.config.dataMode = 'autoMapInputData';
        
        NodeSpecificValidators.validatePostgres(context);
        
        const columnWarnings = context.warnings.filter(w => w.property === 'columns');
        expect(columnWarnings).toHaveLength(0);
      });
    });

    describe('update operation', () => {
      beforeEach(() => {
        context.config = {
          operation: 'update'
        };
      });

      it('should require table name', () => {
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'table',
          message: 'Table name is required for update operation',
          fix: 'Specify the table to update'
        });
      });

      it('should warn about missing updateKey', () => {
        context.config.table = 'users';
        
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.warnings).toContainEqual({
          type: 'missing_common',
          property: 'updateKey',
          message: 'No update key specified',
          suggestion: 'Set updateKey to identify which rows to update (e.g., "id")'
        });
      });
    });

    describe('delete operation', () => {
      beforeEach(() => {
        context.config = {
          operation: 'delete'
        };
      });

      it('should require table name', () => {
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'table',
          message: 'Table name is required for delete operation',
          fix: 'Specify the table to delete from'
        });
      });

      it('should require deleteKey', () => {
        context.config.table = 'users';
        
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'deleteKey',
          message: 'Delete key is required to identify rows',
          fix: 'Set deleteKey (e.g., "id") to specify which rows to delete'
        });
      });
    });

    describe('execute operation', () => {
      beforeEach(() => {
        context.config = {
          operation: 'execute'
        };
      });

      it('should require SQL query', () => {
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'query',
          message: 'SQL query is required',
          fix: 'Provide the SQL query to execute'
        });
      });
    });

    describe('SQL query validation', () => {
      beforeEach(() => {
        context.config = {
          operation: 'execute'
        };
      });

      it('should warn about SQL injection risks', () => {
        context.config.query = 'SELECT * FROM users WHERE id = ${userId}';
        
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.warnings).toContainEqual({
          type: 'security',
          message: 'Query contains template expressions that might be vulnerable to SQL injection',
          suggestion: 'Use parameterized queries with query parameters instead of string interpolation'
        });
      });

      it('should error on DELETE without WHERE', () => {
        context.config.query = 'DELETE FROM users';
        
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'query',
          message: 'DELETE query without WHERE clause will delete all records',
          fix: 'Add a WHERE clause to specify which records to delete'
        });
      });

      it('should warn on UPDATE without WHERE', () => {
        context.config.query = 'UPDATE users SET active = true';
        
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.warnings).toContainEqual({
          type: 'security',
          message: 'UPDATE query without WHERE clause will update all records',
          suggestion: 'Add a WHERE clause to specify which records to update'
        });
      });

      it('should warn about TRUNCATE', () => {
        context.config.query = 'TRUNCATE TABLE users';
        
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.warnings).toContainEqual({
          type: 'security',
          message: 'TRUNCATE will remove all data from the table',
          suggestion: 'Consider using DELETE with WHERE clause if you need to keep some data'
        });
      });

      it('should error on DROP operations', () => {
        context.config.query = 'DROP TABLE users';
        
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'query',
          message: 'DROP operations are extremely dangerous and will permanently delete database objects',
          fix: 'Use this only if you really intend to delete tables/databases permanently'
        });
      });

      it('should suggest specific columns instead of SELECT *', () => {
        context.config.query = 'SELECT * FROM users';
        
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.suggestions).toContain('Consider selecting specific columns instead of * for better performance');
      });

      it('should suggest PostgreSQL-specific dollar quotes', () => {
        context.config.query = 'CREATE FUNCTION test() RETURNS void AS $$ BEGIN END; $$ LANGUAGE plpgsql';
        
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.suggestions).toContain('Dollar-quoted strings detected - ensure they are properly closed');
      });
    });

    describe('connection and error handling', () => {
      it('should suggest connection timeout', () => {
        context.config = {
          operation: 'execute',
          query: 'SELECT * FROM users'
        };
        
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.suggestions).toContain('Consider setting connectionTimeout to handle slow connections');
      });

      it('should suggest error handling for read operations', () => {
        context.config = {
          operation: 'execute',
          query: 'SELECT * FROM users'
        };
        
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          property: 'errorHandling',
          message: 'Database reads can fail due to connection issues',
          suggestion: 'Add onError: "continueRegularOutput" and retryOnFail: true'
        });
        
        expect(context.autofix).toMatchObject({
          onError: 'continueRegularOutput',
          retryOnFail: true,
          maxTries: 3
        });
      });

      it('should suggest different error handling for write operations', () => {
        context.config = {
          operation: 'insert',
          table: 'users'
        };
        
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          property: 'errorHandling',
          message: 'Database writes should handle errors carefully',
          suggestion: 'Add onError: "stopWorkflow" with retryOnFail for transient failures'
        });
        
        expect(context.autofix).toMatchObject({
          onError: 'stopWorkflow',
          retryOnFail: true,
          maxTries: 2,
          waitBetweenTries: 2000
        });
      });

      it('should warn about deprecated continueOnFail', () => {
        context.config = {
          operation: 'execute',
          query: 'SELECT * FROM users',
          continueOnFail: true
        };
        
        NodeSpecificValidators.validatePostgres(context);
        
        expect(context.warnings).toContainEqual({
          type: 'deprecated',
          property: 'continueOnFail',
          message: 'continueOnFail is deprecated. Use onError instead',
          suggestion: 'Replace with onError: "continueRegularOutput" or "stopWorkflow"'
        });
      });
    });
  });

  describe('validateMySQL', () => {
    describe('operations', () => {
      it('should validate insert operation', () => {
        context.config = {
          operation: 'insert'
        };
        
        NodeSpecificValidators.validateMySQL(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'table',
          message: 'Table name is required for insert operation',
          fix: 'Specify the table to insert data into'
        });
      });

      it('should validate update operation', () => {
        context.config = {
          operation: 'update'
        };
        
        NodeSpecificValidators.validateMySQL(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'table',
          message: 'Table name is required for update operation',
          fix: 'Specify the table to update'
        });
      });

      it('should validate delete operation', () => {
        context.config = {
          operation: 'delete'
        };
        
        NodeSpecificValidators.validateMySQL(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'table',
          message: 'Table name is required for delete operation',
          fix: 'Specify the table to delete from'
        });
      });

      it('should validate execute operation', () => {
        context.config = {
          operation: 'execute'
        };
        
        NodeSpecificValidators.validateMySQL(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'query',
          message: 'SQL query is required',
          fix: 'Provide the SQL query to execute'
        });
      });
    });

    describe('MySQL-specific features', () => {
      it('should suggest timezone configuration', () => {
        context.config = {
          operation: 'execute',
          query: 'SELECT NOW()'
        };
        
        NodeSpecificValidators.validateMySQL(context);
        
        expect(context.suggestions).toContain('Consider setting timezone to ensure consistent date/time handling');
      });

      it('should check for MySQL backticks', () => {
        context.config = {
          operation: 'execute',
          query: 'SELECT `name` FROM `users`'
        };
        
        NodeSpecificValidators.validateMySQL(context);
        
        expect(context.suggestions).toContain('Using backticks for identifiers - ensure they are properly paired');
      });
    });

    describe('error handling', () => {
      it('should suggest error handling for queries', () => {
        context.config = {
          operation: 'execute',
          query: 'SELECT * FROM users'
        };
        
        NodeSpecificValidators.validateMySQL(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          property: 'errorHandling',
          message: 'Database queries can fail due to connection issues',
          suggestion: 'Add onError: "continueRegularOutput" and retryOnFail: true'
        });
      });

      it('should suggest error handling for modifications', () => {
        context.config = {
          operation: 'update',
          table: 'users',
          updateKey: 'id'
        };
        
        NodeSpecificValidators.validateMySQL(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          property: 'errorHandling',
          message: 'Database modifications should handle errors carefully',
          suggestion: 'Add onError: "stopWorkflow" with retryOnFail for transient failures'
        });
      });
    });
  });

  describe('validateHttpRequest', () => {
    describe('URL validation', () => {
      it('should require URL', () => {
        context.config = {
          method: 'GET'
        };
        
        NodeSpecificValidators.validateHttpRequest(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'url',
          message: 'URL is required for HTTP requests',
          fix: 'Provide the full URL including protocol (https://...)'
        });
      });

      it('should warn about missing protocol', () => {
        context.config = {
          method: 'GET',
          url: 'example.com/api'
        };
        
        NodeSpecificValidators.validateHttpRequest(context);
        
        expect(context.warnings).toContainEqual({
          type: 'invalid_value',
          property: 'url',
          message: 'URL should start with http:// or https://',
          suggestion: 'Use https:// for secure connections'
        });
      });

      it('should accept URLs with expressions', () => {
        context.config = {
          method: 'GET',
          url: '{{$node.Config.json.apiUrl}}/users'
        };
        
        NodeSpecificValidators.validateHttpRequest(context);
        
        const urlWarnings = context.warnings.filter(w => w.property === 'url');
        expect(urlWarnings).toHaveLength(0);
      });
    });

    describe('method-specific validation', () => {
      it('should suggest body for POST requests', () => {
        context.config = {
          method: 'POST',
          url: 'https://api.example.com/users'
        };
        
        NodeSpecificValidators.validateHttpRequest(context);
        
        expect(context.warnings).toContainEqual({
          type: 'missing_common',
          property: 'sendBody',
          message: 'POST requests typically include a body',
          suggestion: 'Set sendBody: true and configure the body content'
        });
      });

      it('should suggest body for PUT requests', () => {
        context.config = {
          method: 'PUT',
          url: 'https://api.example.com/users/1'
        };
        
        NodeSpecificValidators.validateHttpRequest(context);
        
        expect(context.warnings).toContainEqual({
          type: 'missing_common',
          property: 'sendBody',
          message: 'PUT requests typically include a body',
          suggestion: 'Set sendBody: true and configure the body content'
        });
      });

      it('should suggest body for PATCH requests', () => {
        context.config = {
          method: 'PATCH',
          url: 'https://api.example.com/users/1'
        };
        
        NodeSpecificValidators.validateHttpRequest(context);
        
        expect(context.warnings).toContainEqual({
          type: 'missing_common',
          property: 'sendBody',
          message: 'PATCH requests typically include a body',
          suggestion: 'Set sendBody: true and configure the body content'
        });
      });
    });

    describe('error handling', () => {
      it('should suggest error handling for HTTP requests', () => {
        context.config = {
          method: 'GET',
          url: 'https://api.example.com/data'
        };
        
        NodeSpecificValidators.validateHttpRequest(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          property: 'errorHandling',
          message: 'HTTP requests can fail due to network issues or server errors',
          suggestion: 'Add onError: "continueRegularOutput" and retryOnFail: true for resilience'
        });
        
        expect(context.autofix).toMatchObject({
          onError: 'continueRegularOutput',
          retryOnFail: true,
          maxTries: 3,
          waitBetweenTries: 1000
        });
      });

      it('should handle deprecated continueOnFail', () => {
        context.config = {
          method: 'GET',
          url: 'https://api.example.com/data',
          continueOnFail: true
        };
        
        NodeSpecificValidators.validateHttpRequest(context);
        
        expect(context.warnings).toContainEqual({
          type: 'deprecated',
          property: 'continueOnFail',
          message: 'continueOnFail is deprecated. Use onError instead',
          suggestion: 'Replace with onError: "continueRegularOutput"'
        });
        
        expect(context.autofix.onError).toBe('continueRegularOutput');
        expect(context.autofix.continueOnFail).toBeUndefined();
      });

      it('should handle continueOnFail false', () => {
        context.config = {
          method: 'GET',
          url: 'https://api.example.com/data',
          continueOnFail: false
        };
        
        NodeSpecificValidators.validateHttpRequest(context);
        
        expect(context.autofix.onError).toBe('stopWorkflow');
      });
    });

    describe('retry configuration', () => {
      it('should warn about retrying non-idempotent operations', () => {
        context.config = {
          method: 'POST',
          url: 'https://api.example.com/orders',
          retryOnFail: true,
          maxTries: 5
        };
        
        NodeSpecificValidators.validateHttpRequest(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          property: 'maxTries',
          message: 'POST requests might not be idempotent. Use fewer retries.',
          suggestion: 'Set maxTries: 2 for non-idempotent operations'
        });
      });

      it('should suggest alwaysOutputData for debugging', () => {
        context.config = {
          method: 'GET',
          url: 'https://api.example.com/data',
          retryOnFail: true
        };
        
        NodeSpecificValidators.validateHttpRequest(context);
        
        expect(context.suggestions).toContain('Enable alwaysOutputData to capture error responses for debugging');
        expect(context.autofix.alwaysOutputData).toBe(true);
      });
    });

    describe('authentication and security', () => {
      it('should warn about missing authentication for API endpoints', () => {
        context.config = {
          method: 'GET',
          url: 'https://api.example.com/users'
        };
        
        NodeSpecificValidators.validateHttpRequest(context);
        
        expect(context.warnings).toContainEqual({
          type: 'security',
          property: 'authentication',
          message: 'API endpoints typically require authentication',
          suggestion: 'Configure authentication method (Bearer token, API key, etc.)'
        });
      });

      it('should not warn about authentication for non-API URLs', () => {
        context.config = {
          method: 'GET',
          url: 'https://example.com/public-page'
        };
        
        NodeSpecificValidators.validateHttpRequest(context);
        
        const authWarnings = context.warnings.filter(w => w.property === 'authentication');
        expect(authWarnings).toHaveLength(0);
      });
    });

    describe('timeout', () => {
      it('should suggest timeout configuration', () => {
        context.config = {
          method: 'GET',
          url: 'https://api.example.com/data'
        };
        
        NodeSpecificValidators.validateHttpRequest(context);
        
        expect(context.suggestions).toContain('Consider setting a timeout to prevent hanging requests');
      });
    });
  });

  describe('validateWebhook', () => {
    describe('path validation', () => {
      it('should require webhook path', () => {
        context.config = {
          httpMethod: 'POST'
        };
        
        NodeSpecificValidators.validateWebhook(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'path',
          message: 'Webhook path is required',
          fix: 'Provide a unique path like "my-webhook" or "github-events"'
        });
      });

      it('should warn about leading slash in path', () => {
        context.config = {
          path: '/my-webhook',
          httpMethod: 'POST'
        };
        
        NodeSpecificValidators.validateWebhook(context);
        
        expect(context.warnings).toContainEqual({
          type: 'invalid_value',
          property: 'path',
          message: 'Webhook path should not start with /',
          suggestion: 'Use "webhook-name" instead of "/webhook-name"'
        });
      });
    });

    describe('error handling', () => {
      it('should suggest error handling for webhooks', () => {
        context.config = {
          path: 'my-webhook',
          httpMethod: 'POST'
        };
        
        NodeSpecificValidators.validateWebhook(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          property: 'onError',
          message: 'Webhooks should always send a response, even on error',
          suggestion: 'Set onError: "continueRegularOutput" to ensure webhook responses'
        });
        
        expect(context.autofix.onError).toBe('continueRegularOutput');
      });

      it('should handle deprecated continueOnFail', () => {
        context.config = {
          path: 'my-webhook',
          httpMethod: 'POST',
          continueOnFail: true
        };
        
        NodeSpecificValidators.validateWebhook(context);
        
        expect(context.warnings).toContainEqual({
          type: 'deprecated',
          property: 'continueOnFail',
          message: 'continueOnFail is deprecated. Use onError instead',
          suggestion: 'Replace with onError: "continueRegularOutput"'
        });
        
        expect(context.autofix.onError).toBe('continueRegularOutput');
        expect(context.autofix.continueOnFail).toBeUndefined();
      });
    });

    describe('response mode validation', () => {
      // NOTE: responseNode mode validation was moved to workflow-validator.ts in Phase 5
      // because it requires access to node-level onError property, not just config/parameters.
      // See workflow-validator.ts checkWebhookErrorHandling() method for the actual implementation.
      // The validation cannot be performed at the node-specific-validator level.

      it.skip('should error on responseNode without error handling - MOVED TO WORKFLOW VALIDATOR', () => {
        context.config = {
          path: 'my-webhook',
          httpMethod: 'POST',
          responseMode: 'responseNode'
        };

        NodeSpecificValidators.validateWebhook(context);

        expect(context.errors).toContainEqual({
          type: 'invalid_configuration',
          property: 'responseMode',
          message: 'responseNode mode requires onError: "continueRegularOutput"',
          fix: 'Set onError to ensure response is always sent'
        });
      });

      it.skip('should not error on responseNode with proper error handling - MOVED TO WORKFLOW VALIDATOR', () => {
        context.config = {
          path: 'my-webhook',
          httpMethod: 'POST',
          responseMode: 'responseNode',
          onError: 'continueRegularOutput'
        };

        NodeSpecificValidators.validateWebhook(context);
        
        const responseModeErrors = context.errors.filter(e => e.property === 'responseMode');
        expect(responseModeErrors).toHaveLength(0);
      });
    });

    describe('debugging and security', () => {
      it('should suggest alwaysOutputData for debugging', () => {
        context.config = {
          path: 'my-webhook',
          httpMethod: 'POST'
        };
        
        NodeSpecificValidators.validateWebhook(context);
        
        expect(context.suggestions).toContain('Enable alwaysOutputData to debug webhook payloads');
        expect(context.autofix.alwaysOutputData).toBe(true);
      });

      it('should suggest security measures', () => {
        context.config = {
          path: 'my-webhook',
          httpMethod: 'POST'
        };
        
        NodeSpecificValidators.validateWebhook(context);
        
        expect(context.suggestions).toContain('Consider adding webhook validation (HMAC signature verification)');
        expect(context.suggestions).toContain('Implement rate limiting for public webhooks');
      });
    });
  });

  describe('validateCode', () => {
    describe('empty code validation', () => {
      it('should error on empty JavaScript code', () => {
        context.config = {
          language: 'javaScript',
          jsCode: ''
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'jsCode',
          message: 'Code cannot be empty',
          fix: 'Add your code logic. Start with: return [{json: {result: "success"}}]'
        });
      });

      it('should error on whitespace-only code', () => {
        context.config = {
          language: 'javaScript',
          jsCode: '   \n\t  '
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'jsCode',
          message: 'Code cannot be empty',
          fix: 'Add your code logic. Start with: return [{json: {result: "success"}}]'
        });
      });

      it('should error on empty Python code', () => {
        context.config = {
          language: 'python',
          pythonCode: ''
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'pythonCode',
          message: 'Code cannot be empty',
          fix: 'Add your code logic. Start with: return [{json: {result: "success"}}]'
        });
      });
    });

    describe('JavaScript syntax validation', () => {
      it('should detect duplicate const declarations', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const const x = 5; return [{json: {x}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'jsCode',
          message: 'Syntax error: Duplicate const declaration',
          fix: 'Check your JavaScript syntax'
        });
      });

      it('should warn about await in non-async function', () => {
        context.config = {
          language: 'javaScript',
          jsCode: `
            function fetchData() {
              const result = await fetch('https://api.example.com');
              return [{json: result}];
            }
          `
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          message: 'Using await inside a non-async function',
          suggestion: 'Add async keyword to the function, or use top-level await (Code nodes support it)'
        });
      });

      it('should suggest async usage for $helpers.httpRequest', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const response = $helpers.httpRequest(...); return [{json: response}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.suggestions).toContain('$helpers.httpRequest is async - use: const response = await $helpers.httpRequest(...)');
      });

      it('should warn about DateTime usage', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const now = DateTime(); return [{json: {now}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          message: 'DateTime is from Luxon library',
          suggestion: 'Use DateTime.now() or DateTime.fromISO() for date operations'
        });
      });
    });

    describe('Python syntax validation', () => {
      it('should warn about unnecessary main check', () => {
        context.config = {
          language: 'python',
          pythonCode: `
if __name__ == "__main__":
    result = {"status": "ok"}
    return [{"json": result}]
          `
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'inefficient',
          message: 'if __name__ == "__main__" is not needed in Code nodes',
          suggestion: 'Code node Python runs directly - remove the main check'
        });
      });

      it('should not warn about __name__ without __main__', () => {
        context.config = {
          language: 'python',
          pythonCode: `
module_name = __name__
return [{"json": {"module": module_name}}]
          `
        };
        
        NodeSpecificValidators.validateCode(context);
        
        const mainWarnings = context.warnings.filter(w => w.message.includes('__main__'));
        expect(mainWarnings).toHaveLength(0);
      });

      it('should warn that a third-party import is blocked', () => {
        context.config = {
          language: 'python',
          pythonCode: 'import requests\nreturn [{"json": {"status": "ok"}}]'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          property: 'pythonCode',
          message: 'import requests is blocked unless this instance allowlists the module (n8n Cloud allows none)'
        }));
      });

      it('should warn that a standard library import is blocked', () => {
        context.config = {
          language: 'python',
          pythonCode: 'import json\nreturn [{"json": {"n": len(_items)}}]'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          property: 'pythonCode',
          message: 'import json is blocked unless this instance allowlists the module (n8n Cloud allows none)'
        }));
      });

      it('should name the module of a from-import', () => {
        context.config = {
          language: 'python',
          pythonCode: 'from datetime import datetime\nreturn [{"json": {"n": len(_items)}}]'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: 'import datetime is blocked unless this instance allowlists the module (n8n Cloud allows none)'
        }));
      });

      it('should warn about an import after a colon on the same line', () => {
        context.config = {
          language: 'python',
          pythonCode: 'if True: import json\nreturn [{"json": {"n": len(_items)}}]'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: 'import json is blocked unless this instance allowlists the module (n8n Cloud allows none)'
        }));
      });

      it('should name every module of a comma-separated import with aliases', () => {
        context.config = {
          language: 'python',
          pythonCode: 'import json as j, datetime\nreturn [{"json": {"n": len(_items)}}]'
        };

        NodeSpecificValidators.validateCode(context);

        const blocked = context.warnings
          .filter((w: any) => w.message.includes('is blocked unless'))
          .map((w: any) => w.message);
        expect(blocked).toContain('import json is blocked unless this instance allowlists the module (n8n Cloud allows none)');
        expect(blocked).toContain('import datetime is blocked unless this instance allowlists the module (n8n Cloud allows none)');
      });

      it('should not warn about the word import inside a string', () => {
        context.config = {
          language: 'python',
          pythonCode: 'note = "import json first"\nreturn [{"json": {"note": note, "n": len(_items)}}]'
        };

        NodeSpecificValidators.validateCode(context);

        const importWarnings = context.warnings.filter((w: any) => w.message.includes('is blocked unless'));
        expect(importWarnings).toHaveLength(0);
      });

      it('should check indentation after colons', () => {
        context.config = {
          language: 'python',
          pythonCode: `
def process():
result = "ok"
return [{"json": {"result": result}}]
          `
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'pythonCode',
          message: 'Missing indentation after line 2',
          fix: 'Indent the line after the colon'
        });
      });
    });

    describe('native Python runtime rules', () => {
      const pythonConfig = (pythonCode: string, mode = 'runOnceForAllItems') => ({
        language: 'pythonNative',
        mode,
        pythonCode
      });

      const errorMessages = () => context.errors.map((e: any) => e.message);

      describe('removed Pyodide globals', () => {
        it.each([
          ['_input', '_input.all()', 'Use _items (the list of item dicts)'],
          ['_json', '_json["name"]', 'Use _items[0]["json"]'],
          ['_node', '_node["Webhook"]', 'No equivalent: merge the other branch upstream, or read it in JavaScript'],
          ['_now', 'str(_now)', 'No equivalent: pass the timestamp in from an expression, or import datetime if this instance allowlists it'],
          ['_today', 'str(_today)', 'No equivalent: pass the timestamp in from an expression, or import datetime if this instance allowlists it'],
          ['_jmespath', '_jmespath(data, "a.b")', 'No equivalent: use $jmespath in an expression, or a list comprehension']
        ])('should error on %s', (name, usage, fix) => {
          context.config = pythonConfig(`data = {}\nvalue = ${usage}\nreturn [{"json": {"value": str(value)}}]`);

          NodeSpecificValidators.validateCode(context);

          expect(context.errors).toContainEqual({
            type: 'invalid_value',
            property: 'pythonCode',
            message: `${name} does not exist in native Python - it was removed with the Pyodide runtime`,
            fix
          });
        });

        it('should name the each-item replacement in each-item mode', () => {
          context.config = pythonConfig('row = _json\nreturn {"json": row}', 'runOnceForEachItem');

          NodeSpecificValidators.validateCode(context);

          expect(context.errors).toContainEqual(expect.objectContaining({
            message: '_json does not exist in native Python - it was removed with the Pyodide runtime',
            fix: 'Use _item["json"]'
          }));
        });

        it('should not fire on a similarly named variable', () => {
          context.config = pythonConfig('my_input = _items[0]\nreturn [{"json": my_input["json"]}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_input'))).toHaveLength(0);
        });

        it('should not fire on attribute access with a removed-global name', () => {
          context.config = pythonConfig('return [{"json": {"a": state._json, "b": record._now}} for state, record in zip(_items, _items)]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('does not exist in native Python'))).toHaveLength(0);
        });

        it('should still fire on a reference outside the comprehension that shadows it', () => {
          context.config = pythonConfig('return _json + [_json for _json in _items]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('_json does not exist in native Python - it was removed with the Pyodide runtime');
        });

        it('should not fire on a comprehension output expression bound by its own for', () => {
          context.config = pythonConfig('return [_json for _json in _items]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_json'))).toHaveLength(0);
        });

        it('should not fire on a parameter used in a one-line def suite', () => {
          context.config = pythonConfig('def helper(_json): return _json\n\nreturn [{"json": helper(it["json"])} for it in _items]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_json'))).toHaveLength(0);
        });

        it('should warn about a relative import', () => {
          context.config = pythonConfig('from . import helper\nreturn [{"json": {"n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(context.warnings.some((w: any) => w.message.includes('import helper is blocked'))).toBe(true);
        });

        it('should not fire when the name is imported into scope', () => {
          context.config = pythonConfig('from mod import _json\nreturn [{"json": {"v": _json, "n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_json does not exist'))).toHaveLength(0);
        });

        it('should not fire when the name is an import alias', () => {
          context.config = pythonConfig('import x as _json\nreturn [{"json": {"v": str(_json), "n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_json does not exist'))).toHaveLength(0);
        });

        it('should read a backslash-continued import as one statement', () => {
          context.config = pythonConfig('from pkg \\\n    import _json\nreturn [{"json": {"v": _json, "n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_json does not exist'))).toHaveLength(0);
          expect(context.warnings.some((w: any) => w.message.includes('import pkg is blocked'))).toBe(true);
        });

        it('should warn about every module of a backslash-continued import list', () => {
          context.config = pythonConfig('import first, \\\n    second\nreturn [{"json": {"n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          const blocked = context.warnings
            .filter((w: any) => w.message.includes('is blocked unless'))
            .map((w: any) => w.message);
          expect(blocked).toContain('import first is blocked unless this instance allowlists the module (n8n Cloud allows none)');
          expect(blocked).toContain('import second is blocked unless this instance allowlists the module (n8n Cloud allows none)');
        });

        it('should warn about every module of a parenthesised import list', () => {
          context.config = pythonConfig('from pkg import (\n    alpha,\n    beta,\n)\nreturn [{"json": {"n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(context.warnings.some((w: any) => w.message.includes('import pkg is blocked'))).toBe(true);
        });

        it('should not fire when the code assigns the name itself', () => {
          context.config = pythonConfig('_json = {"count": len(_items)}\nreturn _json');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_json'))).toHaveLength(0);
        });

        it('should not fire when the name is a function parameter', () => {
          context.config = pythonConfig('def transform(_item):\n    return {"json": _item["json"]}\n\nreturn [transform(it) for it in _items]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_item does not exist'))).toHaveLength(0);
        });

        it('should not fire when the name is a lambda parameter', () => {
          context.config = pythonConfig('shape = lambda _item: {"json": _item["json"]}\nreturn [shape(it) for it in _items]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_item does not exist'))).toHaveLength(0);
        });

        it('should still fire on a top-level reference when only a helper binds the name', () => {
          context.config = pythonConfig([
            'def helper(_json):',
            '    return _json',
            '',
            'return {"v": _json, "n": len(_items)}'
          ].join('\n'));

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('_json does not exist in native Python - it was removed with the Pyodide runtime');
        });

        it('should fire on a name used as a parameter default', () => {
          context.config = pythonConfig('def helper(x=_json):\n    return x\n\nreturn [{"json": {"v": helper()}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('_json does not exist in native Python - it was removed with the Pyodide runtime');
        });

        it('should fire on a name used as a lambda parameter default', () => {
          context.config = pythonConfig('shape = lambda x=_json: x\nreturn [{"json": {"v": shape()}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('_json does not exist in native Python - it was removed with the Pyodide runtime');
        });

        it('should treat destructuring and annotated assignment as bindings', () => {
          context.config = pythonConfig('_json, other = {"a": 1}, 2\n_now: dict = {}\nreturn [{"json": {"a": _json, "b": other, "c": _now}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_json') || m.includes('_now'))).toHaveLength(0);
        });

        it('should not see a string literal nested in an f-string field', () => {
          context.config = pythonConfig(`label = f"{'_json'}"\nreturn [{"json": {"label": label, "n": len(_items)}}]`);

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_json'))).toHaveLength(0);
        });

        it('should see a legacy global inside an f-string replacement field', () => {
          context.config = pythonConfig('msg = f"{_input.all()}"\nreturn [{"json": {"msg": msg}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('_input does not exist in native Python - it was removed with the Pyodide runtime');
        });

        it('should not fire on a legacy global inside a string', () => {
          context.config = pythonConfig('note = "replace _input.all() with _items"\nreturn [{"json": {"note": note, "n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_input'))).toHaveLength(0);
        });
      });

      describe('mode-bound input variables', () => {
        it('should error on _items in each-item mode', () => {
          context.config = pythonConfig('return {"json": {"n": len(_items)}}', 'runOnceForEachItem');

          NodeSpecificValidators.validateCode(context);

          expect(context.errors).toContainEqual(expect.objectContaining({
            message: '_items does not exist in "Run Once for Each Item" mode',
            fix: 'Use _item, or switch mode to runOnceForAllItems'
          }));
        });

        it('should error on _item in all-items mode', () => {
          context.config = pythonConfig('return [{"json": _item["json"]}]');

          NodeSpecificValidators.validateCode(context);

          expect(context.errors).toContainEqual(expect.objectContaining({
            message: '_item does not exist in "Run Once for All Items" mode'
          }));
        });

        it('should not fire on attribute access named like a mode variable', () => {
          context.config = pythonConfig('return {"json": {"n": len(record._items)}}', 'runOnceForEachItem');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_items does not exist'))).toHaveLength(0);
        });

        it('should still fire when _items is only a comprehension iterable', () => {
          context.config = pythonConfig('return {"json": {"n": sum(1 for it in _items)}}', 'runOnceForEachItem');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('_items does not exist in "Run Once for Each Item" mode');
        });

        it('should not fire when _item is a loop target', () => {
          context.config = pythonConfig('out = []\nfor _item in _items:\n    out.append({"json": _item["json"]})\nreturn out');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_item does not exist'))).toHaveLength(0);
        });

        it('should not fire when _item is assigned', () => {
          context.config = pythonConfig('_item = _items[0]\nreturn [{"json": _item["json"]}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_item does not exist'))).toHaveLength(0);
        });

        it('should still fire when _item is only read', () => {
          context.config = pythonConfig('return [{"json": _item["json"]}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('_item does not exist in "Run Once for All Items" mode');
        });

        it('should skip the mode check when mode is an expression', () => {
          context.config = pythonConfig('return [{"json": _item["json"]}]', '={{ $json.codeMode }}');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('does not exist in "Run Once'))).toHaveLength(0);
        });

        it('should not read _items as _item in all-items mode', () => {
          context.config = pythonConfig('return [{"json": it["json"]} for it in _items]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('_item does not exist'))).toHaveLength(0);
        });

        it('should accept _item in each-item mode', () => {
          context.config = pythonConfig('return {"json": _item["json"]}', 'runOnceForEachItem');

          NodeSpecificValidators.validateCode(context);

          expect(context.errors).toHaveLength(0);
        });
      });

      describe('dict access', () => {
        it('should error on .json attribute access', () => {
          context.config = pythonConfig('total = sum(it.json["amount"] for it in _items)\nreturn [{"json": {"total": total}}]');

          NodeSpecificValidators.validateCode(context);

          expect(context.errors).toContainEqual(expect.objectContaining({
            message: 'Items are dicts: .json attribute access raises AttributeError',
            fix: 'Use dict access: item["json"]["field"] or item["json"].get("field")'
          }));
        });

        it('should error on _items[0].json', () => {
          context.config = pythonConfig('first = _items[0].json\nreturn [{"json": first}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('Items are dicts: .json attribute access raises AttributeError');
        });

        it('should not flag a .json() call', () => {
          context.config = pythonConfig('body = response.json()\nreturn [{"json": {"body": body, "n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('.json attribute access'))).toHaveLength(0);
        });

        it('should not flag a .json filename in a string', () => {
          context.config = pythonConfig('name = "report.json"\nreturn [{"json": {"name": name, "n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('.json attribute access'))).toHaveLength(0);
        });
      });

      describe('class definitions', () => {
        it('should error on a class definition', () => {
          context.config = pythonConfig('class Box:\n    pass\n\nreturn [{"json": {"n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(context.errors).toContainEqual(expect.objectContaining({
            message: 'class definitions fail in the sandbox: __build_class__ not found',
            fix: 'Use dicts and plain functions instead of a class'
          }));
        });

        it('should not flag the word class in a string', () => {
          context.config = pythonConfig('label = "class Box"\nreturn [{"json": {"label": label, "n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('__build_class__'))).toHaveLength(0);
        });
      });

      describe('denied builtins', () => {
        it.each(['type', 'getattr', 'hasattr', 'setattr', 'vars', 'dir', 'globals', 'locals', 'open', 'input', 'compile', 'eval', 'exec'])(
          'should error on %s()',
          (builtin) => {
            context.config = pythonConfig(`x = ${builtin}(_items)\nreturn [{"json": {"x": str(x)}}]`);

            NodeSpecificValidators.validateCode(context);

            expect(errorMessages()).toContain(`${builtin}() is denied in the Python sandbox and raises NameError`);
          }
        );

        it('should error on a bare reference, not only a call', () => {
          context.config = pythonConfig('fn = eval\nreturn [{"json": {"n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('eval() is denied in the Python sandbox and raises NameError');
        });

        it('should not flag attribute access with a denied name', () => {
          context.config = pythonConfig('return [{"json": {"t": obj.type}} for obj in _items]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('type() is denied'))).toHaveLength(0);
        });

        it('should not flag a keyword-argument name', () => {
          context.config = pythonConfig('def render(type=None):\n    return type\n\nreturn [{"json": {"v": render(type=1)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('type() is denied'))).toHaveLength(0);
        });

        it('should not flag a name imported into scope', () => {
          context.config = pythonConfig('from builtins import type\nreturn [{"json": {"t": str(type(1))}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('type() is denied'))).toHaveLength(0);
          expect(context.warnings.some((w: any) => w.message.includes('import builtins is blocked'))).toBe(true);
        });

        it('should not flag a call to a locally defined function of the same name', () => {
          context.config = pythonConfig('def type(value):\n    return "n" if isinstance(value, int) else "s"\n\nreturn [{"json": {"t": type(it["json"].get("v"))}} for it in _items]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('type() is denied'))).toHaveLength(0);
        });

        it('should still flag a top-level call when only a helper rebinds the name', () => {
          context.config = pythonConfig([
            'def helper():',
            '    type = str',
            '    return type(1)',
            '',
            'return [{"json": {"a": helper(), "b": type(1)}}]'
          ].join('\n'));

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('type() is denied in the Python sandbox and raises NameError');
        });

        it('should flag a denied builtin used as a parameter default', () => {
          context.config = pythonConfig('def helper(x=type(1)):\n    return x\n\nreturn [{"json": {"v": helper()}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('type() is denied in the Python sandbox and raises NameError');
        });

        it('should not see a denied builtin nested in an f-string string literal', () => {
          context.config = pythonConfig(`label = f"{'type(1)'}"\nreturn [{"json": {"label": label, "n": len(_items)}}]`);

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('type() is denied'))).toHaveLength(0);
        });

        it('should not flag an attribute call with the same name', () => {
          context.config = pythonConfig('x = shape.type(_items)\nreturn [{"json": {"x": str(x)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('type() is denied'))).toHaveLength(0);
        });

        it('should not flag an identifier that merely ends with a denied name', () => {
          context.config = pythonConfig('x = user_input(_items)\nreturn [{"json": {"x": str(x)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('input() is denied'))).toHaveLength(0);
        });

        it('should not flag a denied builtin inside a string', () => {
          context.config = pythonConfig('note = "do not call eval(x)"\nreturn [{"json": {"note": note, "n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('denied in the Python sandbox'))).toHaveLength(0);
        });

        it('should not duplicate the eval warning from the security pass', () => {
          context.config = pythonConfig('x = eval("1+1")\nreturn [{"json": {"x": x, "n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(context.warnings.filter((w: any) => w.message.includes('Avoid eval()'))).toHaveLength(0);
        });
      });

      describe('dunder access', () => {
        it.each([
          ['attribute access', 'name = _items[0].__class__'],
          ['bare __class__', 'name = __class__'],
          ['__builtins__', 'name = __builtins__'],
          ['__import__', 'mod = __import__("json")']
        ])('should error on %s', (_label, snippet) => {
          context.config = pythonConfig(`${snippet}\nreturn [{"json": {"name": str(name if "name" in dir() else mod)}}]`);

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('Dunder access is rejected before the code runs: Security violations detected');
        });

        it('should error on a dunder reached through a format string', () => {
          context.config = pythonConfig('leak = "{0.__class__}".format(_items)\nreturn [{"json": {"leak": leak}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('Dunder access is rejected before the code runs: Security violations detected');
        });

        it('should not error on a dunder in a string that is never formatted', () => {
          context.config = pythonConfig('label = "{obj.__class__}"\nreturn [{"json": {"label": label, "n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.startsWith('Dunder access'))).toHaveLength(0);
        });

        it('should not error on a dunder mentioned in a comment', () => {
          context.config = pythonConfig('# never use {0.__class__} here\nreturn [{"json": {"n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.startsWith('Dunder access'))).toHaveLength(0);
        });

        it('should report dunder access once', () => {
          context.config = pythonConfig('a = _items[0].__class__\nb = __builtins__\nreturn [{"json": {"a": str(a), "b": str(b)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.startsWith('Dunder access'))).toHaveLength(1);
        });

        it('should keep the __main__ warning and not raise a dunder error for it', () => {
          context.config = pythonConfig('if __name__ == "__main__":\n    pass\n\nreturn [{"json": {"n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(context.warnings).toContainEqual(expect.objectContaining({
            message: 'if __name__ == "__main__" is not needed in Code nodes'
          }));
          expect(errorMessages().filter(m => m.startsWith('Dunder access'))).toHaveLength(0);
        });
      });

      describe('global statement', () => {
        it('should error on global', () => {
          context.config = pythonConfig('total = 0\n\ndef add(n):\n    global total\n    total += n\n\nfor it in _items:\n    add(it["json"].get("amount", 0))\n\nreturn [{"json": {"total": total}}]');

          NodeSpecificValidators.validateCode(context);

          expect(context.errors).toContainEqual(expect.objectContaining({
            message: 'global does not work: your code runs inside a wrapper function',
            fix: 'Use nonlocal instead of global'
          }));
        });

        it('should not flag nonlocal', () => {
          context.config = pythonConfig('total = 0\n\ndef add(n):\n    nonlocal total\n    total += n\n\nfor it in _items:\n    add(it["json"].get("amount", 0))\n\nreturn [{"json": {"total": total}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('global does not work'))).toHaveLength(0);
        });

        it('should not flag the word global in a string', () => {
          context.config = pythonConfig('scope = "global"\nreturn [{"json": {"scope": scope, "n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('global does not work'))).toHaveLength(0);
        });

        it('should not flag a top-level global, which is a harmless no-op', () => {
          context.config = pythonConfig('global cache\ncache = {"seen": len(_items)}\nreturn [{"json": cache}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('global does not work'))).toHaveLength(0);
        });

        it('should flag a global in a function whose header ends on its own line', () => {
          context.config = pythonConfig([
            'counter = 0',
            '',
            'def helper(',
            '):',
            '    global counter',
            '    return 1',
            '',
            'return [{"json": {"n": helper() + len(_items)}}]'
          ].join('\n'));

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('global does not work: your code runs inside a wrapper function');
        });

        it('should flag a global nested two levels deep in a function', () => {
          context.config = pythonConfig([
            'total = 0',
            '',
            'def outer():',
            '    def inner():',
            '        global total',
            '        return 1',
            '    return inner()',
            '',
            'return [{"json": {"total": total + outer(), "n": len(_items)}}]'
          ].join('\n'));

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('global does not work: your code runs inside a wrapper function');
        });
      });

      describe('return-shape scanning', () => {
        it('should not error on a primitive return that only appears in a comment', () => {
          context.config = pythonConfig('# TODO: return None when the list is empty\nreturn [{"json": {"n": len(_items)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('Cannot return primitive values'))).toHaveLength(0);
        });

        it('should error on an f-string return', () => {
          context.config = pythonConfig('return f"processed {len(_items)} items"');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('Cannot return primitive values directly');
        });

        it.each(['-1', '+1', '.5'])('should error on a signed or leading-dot primitive return (%s)', (literal) => {
          context.config = pythonConfig(`return ${literal}`);

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('Cannot return primitive values directly');
        });

        it('should not error on a negated identifier return', () => {
          context.config = pythonConfig('total = len(_items)\nreturn [{"json": {"t": -total}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('Cannot return primitive values'))).toHaveLength(0);
        });

        it('should flag a parenthesised list return in each-item mode', () => {
          context.config = pythonConfig('return ([{"json": _item["json"]}])', 'runOnceForEachItem');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('Returning a list in "Run Once for Each Item" mode fails: a \'json\' property isn\'t a dictionary');
        });

        it('should not flag a parenthesised dict return in each-item mode', () => {
          context.config = pythonConfig('return ({"json": _item["json"]})', 'runOnceForEachItem');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('Run Once for Each Item" mode fails'))).toHaveLength(0);
        });

        it('should still error on a plain string return', () => {
          context.config = pythonConfig('return "success"');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('Cannot return primitive values directly');
        });

        it('should not read a multi-line def header as ending the function body', () => {
          context.config = pythonConfig([
            'def helper(',
            '    value',
            '):',
            '    return None',
            '',
            'helper(1)',
            'return {"ok": True, "n": len(_items)}'
          ].join('\n'));

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('Cannot return primitive values'))).toHaveLength(0);
        });

        it('should not flag indexing into a returned list in each-item mode', () => {
          context.config = pythonConfig('return [{"json": _item["json"]}][0]', 'runOnceForEachItem');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('Run Once for Each Item" mode fails'))).toHaveLength(0);
        });

        it('should flag a multi-line list return in each-item mode', () => {
          context.config = pythonConfig('return [\n    {"json": _item["json"]}\n]', 'runOnceForEachItem');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('Returning a list in "Run Once for Each Item" mode fails: a \'json\' property isn\'t a dictionary');
        });

        it('should not swallow the lines after a single-line def', () => {
          context.config = pythonConfig('def helper(): return 1\nvalue = helper()\nreturn "value is " + str(value)');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('Cannot return primitive values directly');
        });

        it('should not flag an indexed _items return in each-item mode', () => {
          context.config = pythonConfig('return _items[0]', 'runOnceForEachItem');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('Run Once for Each Item" mode fails'))).toHaveLength(0);
        });

        it('should flag a list return that ends with a semicolon in each-item mode', () => {
          context.config = pythonConfig('return [_item];', 'runOnceForEachItem');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('Returning a list in "Run Once for Each Item" mode fails: a \'json\' property isn\'t a dictionary');
        });

        it('should not error on an identifier that starts with a literal keyword', () => {
          context.config = pythonConfig('None_of_them = [{"json": {"n": len(_items)}}]\nreturn None_of_them');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('Cannot return primitive values'))).toHaveLength(0);
        });
      });

      describe('input reference warning', () => {
        it('should name _items in all-items mode', () => {
          context.config = pythonConfig('value = 1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9 + 10\nreturn [{"json": {"value": value}}]');

          NodeSpecificValidators.validateCode(context);

          expect(context.warnings).toContainEqual(expect.objectContaining({
            message: 'Code doesn\'t reference input data',
            suggestion: 'Access input with: _items (the list of item dicts)'
          }));
        });

        it('should name _item in each-item mode', () => {
          context.config = pythonConfig('value = 1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9 + 10\nreturn {"json": {"value": value}}', 'runOnceForEachItem');

          NodeSpecificValidators.validateCode(context);

          expect(context.warnings).toContainEqual(expect.objectContaining({
            suggestion: 'Access input with: _item (the current item dict)'
          }));
        });

        it('should not warn when legacy globals are used (the error covers it)', () => {
          context.config = pythonConfig('rows = _input.all()\nreturn [{"json": {"count": len(rows), "padding": "xxxxxxxxxxxxxxxxxxxx"}}]');

          NodeSpecificValidators.validateCode(context);

          expect(context.warnings.filter((w: any) => w.message === 'Code doesn\'t reference input data')).toHaveLength(0);
        });
      });

      describe('JavaScript-only advice stays out of Python', () => {
        it('should not warn about $now() style helpers for Python', () => {
          context.config = pythonConfig('keys = list(_items[0]["json"].keys())\nreturn [{"json": {"keys": keys}}]');

          NodeSpecificValidators.validateCode(context);

          expect(context.warnings.filter((w: any) => w.message.includes('expression-only function'))).toHaveLength(0);
        });

        it('should not run the JMESPath numeric check for Python', () => {
          context.config = pythonConfig('q = _jmespath(_items, "[?age >= 18]")\nreturn [{"json": {"q": str(q)}}]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.includes('JMESPath numeric literal'))).toHaveLength(0);
          expect(errorMessages()).toContain('_jmespath does not exist in native Python - it was removed with the Pyodide runtime');
        });
      });

      describe('the JavaScript items variable', () => {
        it('should error on a bare items reference', () => {
          context.config = pythonConfig('return [{"json": it["json"]} for it in items]');

          NodeSpecificValidators.validateCode(context);

          expect(context.errors).toContainEqual(expect.objectContaining({
            message: 'items does not exist in native Python; use _items (all-items mode) or _item (each-item mode)',
            fix: 'Use _items (the list of item dicts)'
          }));
        });

        it('should name _item in each-item mode', () => {
          context.config = pythonConfig('return {"json": items[0]["json"]}', 'runOnceForEachItem');

          NodeSpecificValidators.validateCode(context);

          expect(context.errors).toContainEqual(expect.objectContaining({
            fix: 'Use _item (the current item dict)'
          }));
        });

        it('should error on a bare items call', () => {
          context.config = pythonConfig('return items(_items)');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('items does not exist in native Python; use _items (all-items mode) or _item (each-item mode)');
        });

        it('should not fire on a dict .items() call', () => {
          context.config = pythonConfig('return [{"json": dict(it["json"].items())} for it in _items]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.startsWith('items does not exist'))).toHaveLength(0);
        });

        it('should not fire on a for loop over .items()', () => {
          context.config = pythonConfig('out = []\nfor it in _items:\n    for k, v in it["json"].items():\n        out.append({"json": {"k": k, "v": v}})\nreturn out');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.startsWith('items does not exist'))).toHaveLength(0);
        });

        it('should not fire when the code binds items itself', () => {
          context.config = pythonConfig('items = _items\nreturn [{"json": it["json"]} for it in items]');

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages().filter(m => m.startsWith('items does not exist'))).toHaveLength(0);
        });
      });

      describe('upper-case f-string prefixes', () => {
        it.each(['F', 'Rf', 'fR'])('should see a replacement field in a %s-string', (prefix) => {
          context.config = pythonConfig(`msg = ${prefix}"{_input.all()}"\nreturn [{"json": {"msg": msg}}]`);

          NodeSpecificValidators.validateCode(context);

          expect(errorMessages()).toContain('_input does not exist in native Python - it was removed with the Pyodide runtime');
        });
      });

      describe('adversarial input stays fast', () => {
        const budgetMs = 500;

        it.each([
          ['unclosed def headers', 'def f(\n'],
          ['unclosed list returns', 'return [\n'],
          ['bare returns', 'return _items\n'],
          ['tab-padded bare returns', 'return\t_items\t\t\t\t\t\t\t\t\n'],
          ['tab-padded imports', 'import\tjson\t\t\t\t\t\t\t\t\n'],
          ['tab runs', '\t'.repeat(64) + '\n']
        ])('should validate 200 KB of %s under the budget', (_label, unit) => {
          const pythonCode = unit.repeat(Math.ceil(200_000 / unit.length));
          context.config = pythonConfig(pythonCode);

          const started = Date.now();
          NodeSpecificValidators.validateCode(context);
          const elapsed = Date.now() - started;

          expect(elapsed).toBeLessThan(budgetMs);
        });
      });

      it('should report nothing for idiomatic native Python', () => {
        context.config = pythonConfig([
          'results = []',
          'for it in _items:',
          '    row = it["json"]',
          '    if not row.get("active"):',
          '        continue',
          '    results.append({"json": {"name": row.get("name", "").title()}})',
          '',
          'return results'
        ].join('\n'));

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toHaveLength(0);
      });
    });

    describe('return statement validation', () => {
      it('should error on missing return statement', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const result = {status: "ok"}; // missing return'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'jsCode',
          message: 'Code must return data for the next node',
          fix: 'Add: return [{json: {result: "success"}}]'
        });
      });

      it('should not error on object return without array (n8n auto-wraps a bare object)', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'return {status: "ok"};'
        };

        NodeSpecificValidators.validateCode(context);

        const returnErrors = context.errors.filter(e => e.message === 'Return value must be an array of objects');
        expect(returnErrors).toHaveLength(0);
      });

      it('should error on primitive return', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'return "success";'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'jsCode',
          message: 'Cannot return primitive values directly',
          fix: 'Return array of objects: return [{json: {value: yourData}}]'
        });
      });

      it('should not error on primitive return inside helper functions', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'function isValid(item) { return false; }\nconst items = $input.all();\nreturn items.filter(isValid).map(i => ({json: i.json}));'
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(e => e.message === 'Cannot return primitive values directly');
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should not error on primitive return inside arrow function helpers', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const isValid = (item) => { return false; };\nreturn $input.all().filter(isValid).map(i => ({json: i.json}));'
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(e => e.message === 'Cannot return primitive values directly');
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should not error on primitive return inside async function helpers', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'async function fetchData(url) { return null; }\nconst data = await fetchData("https://api.example.com");\nreturn [{json: {data}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(e => e.message === 'Cannot return primitive values directly');
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should not error on primitive-looking returns in comments or strings', () => {
        context.config = {
          language: 'javaScript',
          jsCode: [
            'const quoted = "not code: return \\"bad\\"";',
            'const templated = `not code: return false`;',
            '// return "bad";',
            '/* return null; */',
            'return [{json: {quoted, templated}}];',
          ].join('\n')
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(e => e.message === 'Cannot return primitive values directly');
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should not error on primitive helper returns inside nested blocks', () => {
        context.config = {
          language: 'javaScript',
          jsCode: [
            'const normalize = (value) => {',
            '  /* helper can return primitives */',
            '  if (!value) { return ""; }',
            '  return value;',
            '};',
            'return [{json: {value: normalize("ok")}}];',
          ].join('\n')
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(e => e.message === 'Cannot return primitive values directly');
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should not error on primitive return inside object-method shorthand', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const o = { foo() { return 1; } };\nreturn [{json: o}];'
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(e => e.message === 'Cannot return primitive values directly');
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should not error on primitive return inside class methods', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'class A { m() { return false; } }\nreturn [{json: {}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(e => e.message === 'Cannot return primitive values directly');
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should not error on primitive return inside generator functions', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'function* gen() { return 1; }\nreturn [{json: {}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(e => e.message === 'Cannot return primitive values directly');
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should not error when a helper uses a regex literal containing braces', () => {
        context.config = {
          language: 'javaScript',
          jsCode: "const clean = (s) => { s = s.replace(/[/{}]/g, ''); return false; };\nreturn [{json: {ok: clean('x')}}];"
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(e => e.message === 'Cannot return primitive values directly');
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should not error on a helper whose params contain nested parentheses', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'function normalize(item = $input.first()) { return null; }\nreturn [{json: {v: normalize()}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(e => e.message === 'Cannot return primitive values directly');
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should not error on an arrow helper with a function-call default param', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const pick = (x = Math.max(1, 2)) => { return false; };\nreturn [{json: {v: pick()}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(e => e.message === 'Cannot return primitive values directly');
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should flag a primitive return inside a for-await block (not treat it as a function body)', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'for await (const item of source) { return "bad"; }'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual(
          expect.objectContaining({ message: 'Cannot return primitive values directly' })
        );
      });

      it('should not flag a valid for-await loop with a top-level array return', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const results = [];\nfor await (const x of items) { results.push(x); }\nreturn [{json: {results}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(e => e.message === 'Cannot return primitive values directly');
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should report missing return when the only return is in a comment or string', () => {
        context.config = {
          language: 'javaScript',
          jsCode: '// return "bad"\nconst x = 1;'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual(
          expect.objectContaining({ message: 'Code must return data for the next node' })
        );
      });

      it('should still error on a real primitive return when a regex literal is present', () => {
        context.config = {
          language: 'javaScript',
          jsCode: "const m = 'a'.match(/b/);\nreturn 7;"
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual(
          expect.objectContaining({ message: 'Cannot return primitive values directly' })
        );
      });

      it('should not flag an identifier that merely starts with a primitive keyword', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'function f(x){ return x; }\nconst trueItems = [{json: {}}];\nreturn trueItems;'
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(e => e.message === 'Cannot return primitive values directly');
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should treat division after a string literal as division, not a regex', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const ratio = "10" / 2;\nreturn [{json: {ratio}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const missing = context.errors.filter(e => e.message === 'Code must return data for the next node');
        expect(missing).toHaveLength(0);
      });

      it('should recognize a helper body when a block comment sits before its brace', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'function normalize() /* note */ { return null; }\nreturn [{json: {v: normalize()}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(e => e.message === 'Cannot return primitive values directly');
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should still error on primitive top-level return when helper functions exist', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const isValid = (item) => { return false; };\nconst items = $input.all();\nif (!items.length) return "empty";\nreturn items.filter(isValid).map(i => ({json: i.json}));'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          message: 'Cannot return primitive values directly'
        }));
      });

      it('should still error on primitive try-block return when helper functions exist', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'function normalize(item) { return null; }\ntry {\n  const items = $input.all();\n  return "bad";\n} catch (error) {\n  return [{json: {error: error.message}}];\n}'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          message: 'Cannot return primitive values directly'
        }));
      });

      it('should still error on primitive return without helper functions', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'return "success";'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          message: 'Cannot return primitive values directly'
        }));
      });

      it('should still check primitive returns in very large code blocks', () => {
        context.config = {
          language: 'javaScript',
          jsCode: `${'const padding = 1;\n'.repeat(12000)}return "too large";`
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          message: 'Cannot return primitive values directly'
        }));
      });

      it('should not error on bare object return in runOnceForEachItem mode', () => {
        context.config = {
          language: 'javaScript',
          mode: 'runOnceForEachItem',
          jsCode: 'return {status: "ok", data: 123};'
        };

        NodeSpecificValidators.validateCode(context);

        const returnErrors = context.errors.filter(
          (e: any) => e.message === 'Return value must be an array of objects'
        );
        expect(returnErrors).toHaveLength(0);
      });

      it('should not error on primitive return in runOnceForEachItem mode', () => {
        context.config = {
          language: 'javaScript',
          mode: 'runOnceForEachItem',
          jsCode: 'return "success";'
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(
          (e: any) => e.message === 'Cannot return primitive values directly'
        );
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should not error on bare object return in runOnceForAllItems mode (n8n auto-wraps)', () => {
        context.config = {
          language: 'javaScript',
          mode: 'runOnceForAllItems',
          jsCode: 'return {status: "ok"};'
        };

        NodeSpecificValidators.validateCode(context);

        const returnErrors = context.errors.filter(e => e.message === 'Return value must be an array of objects');
        expect(returnErrors).toHaveLength(0);
      });

      it('should error on Python primitive return', () => {
        context.config = {
          language: 'python',
          pythonCode: 'return "success"'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'pythonCode',
          message: 'Cannot return primitive values directly',
          fix: 'Return list of dicts: return [{"json": {"value": your_data}}]'
        });
      });

      it('should accept a bare dict return in runOnceForAllItems mode', () => {
        context.config = {
          language: 'python',
          mode: 'runOnceForAllItems',
          pythonCode: 'return {"count": len(_items)}'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toHaveLength(0);
      });

      it('should accept a list of plain dicts in runOnceForAllItems mode', () => {
        context.config = {
          language: 'python',
          mode: 'runOnceForAllItems',
          pythonCode: 'return [{"name": it["json"]["name"]} for it in _items]'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toHaveLength(0);
      });

      it('should not error on Python bare dict return in runOnceForEachItem mode', () => {
        context.config = {
          language: 'python',
          mode: 'runOnceForEachItem',
          pythonCode: 'return {"status": _item["json"]["status"]}'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toHaveLength(0);
      });

      it('should error on a list return in runOnceForEachItem mode', () => {
        context.config = {
          language: 'python',
          mode: 'runOnceForEachItem',
          pythonCode: 'return [{"json": _item["json"]}]'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          property: 'pythonCode',
          message: 'Returning a list in "Run Once for Each Item" mode fails: a \'json\' property isn\'t a dictionary'
        }));
      });

      it('should error on returning list() in runOnceForEachItem mode', () => {
        context.config = {
          language: 'python',
          mode: 'runOnceForEachItem',
          pythonCode: 'rows = _item["json"]["rows"]\nreturn list(rows)'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          message: 'Returning a list in "Run Once for Each Item" mode fails: a \'json\' property isn\'t a dictionary'
        }));
      });

      it('should not read a helper function\'s list return as the node return', () => {
        context.config = {
          language: 'python',
          mode: 'runOnceForEachItem',
          pythonCode: [
            'def rows(d):',
            '    return [d]',
            '',
            'return {"json": {"rows": rows(_item["json"])}}'
          ].join('\n')
        };

        NodeSpecificValidators.validateCode(context);

        const listErrors = context.errors.filter((e: any) => e.message.includes('Run Once for Each Item'));
        expect(listErrors).toHaveLength(0);
      });

      it('should error on array of non-objects', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'return ["item1", "item2"];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'jsCode',
          message: 'Array items must be objects with json property',
          fix: 'Use: return [{json: {value: "data"}}] not return ["data"]'
        });
      });

      it('should suggest proper items return format', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'return items;'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.suggestions).toContain(
          'Returning items directly is fine if they already have {json: ...} structure. ' +
          'To modify: return items.map(item => ({json: {...item.json, newField: "value"}}))'
        );
      });
    });

    describe('n8n variable usage', () => {
      it('should warn when code doesn\'t reference input data', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const result = Math.random(); return [{json: {result}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          message: 'Code doesn\'t reference input data',
          suggestion: 'Access input with: items, $input.all(), or $json (single-item mode)'
        });
      });

      it('should error on expression syntax in code', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const name = {{$json.name}}; return [{json: {name}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'jsCode',
          message: 'Expression syntax {{...}} is not valid in Code nodes',
          fix: 'Use regular JavaScript/Python syntax without double curly braces'
        });
      });

      it('should warn about wrong $node syntax', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const data = $node[\'Previous Node\'].json; return [{json: data}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'invalid_value',
          property: 'jsCode',
          message: 'Use $(\'Node Name\') instead of $node[\'Node Name\'] in Code nodes',
          suggestion: 'Replace $node[\'NodeName\'] with $(\'NodeName\')'
        });
      });

      it('should warn about expression-only functions', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const now = $now(); return [{json: {now}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'invalid_value',
          property: 'jsCode',
          message: '$now() is an expression-only function not available in Code nodes',
          suggestion: 'See Code node documentation for alternatives'
        });
      });

      it('should warn about invalid $ usage', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const value = $; return [{json: {value}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          message: 'Invalid $ usage detected',
          suggestion: 'n8n variables start with $: $json, $input, $node, $workflow, $execution'
        });
      });

      it('should not warn about $() node reference syntax', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const data = $("Previous Node").first().json;\nreturn [{json: data}];'
        };

        NodeSpecificValidators.validateCode(context);

        const dollarWarnings = context.warnings.filter(w => w.message === 'Invalid $ usage detected');
        expect(dollarWarnings).toHaveLength(0);
      });

      it('should not warn about $_ variables', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const $_temp = 1;\nreturn [{json: {value: $_temp}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const dollarWarnings = context.warnings.filter(w => w.message === 'Invalid $ usage detected');
        expect(dollarWarnings).toHaveLength(0);
      });

      it('should correct helpers usage', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const result = helpers.httpRequest(); return [{json: {result}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'invalid_value',
          property: 'jsCode',
          message: 'Use $helpers not helpers',
          suggestion: 'Change helpers. to $helpers.'
        });
      });

      it('should warn about $helpers availability', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const result = await $helpers.httpRequest(); return [{json: {result}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          message: '$helpers availability varies by n8n version',
          suggestion: 'Check availability first: if (typeof $helpers !== "undefined" && $helpers.httpRequest) { ... }'
        });
      });

      it('should error on incorrect getWorkflowStaticData usage', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const data = $helpers.getWorkflowStaticData(); return [{json: data}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'jsCode',
          message: '$helpers.getWorkflowStaticData() will cause "$helpers is not defined" error',
          fix: 'Use $getWorkflowStaticData("global") or $getWorkflowStaticData("node") directly'
        });
      });

      it('should warn about wrong JMESPath parameter order', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const result = $jmespath("name", data); return [{json: {result}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'invalid_value',
          property: 'jsCode',
          message: 'Code node $jmespath has reversed parameter order: $jmespath(data, query)',
          suggestion: 'Use: $jmespath(dataObject, "query.path") not $jmespath("query.path", dataObject)'
        });
      });

      it('should warn about webhook data access', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const payload = items[0].json.payload; return [{json: {payload}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          message: 'If processing webhook data, remember it\'s nested under .body',
          suggestion: 'Webhook payloads are at items[0].json.body, not items[0].json'
        });
      });

      it('should warn about webhook data access when webhook node is referenced', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const webhookData = $("Webhook"); const data = items[0].json.someField; return [{json: {data}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'invalid_value',
          property: 'jsCode',
          message: 'Webhook data is nested under .body property',
          suggestion: 'Use items[0].json.body.fieldName instead of items[0].json.fieldName for webhook data'
        });
      });

      it('should warn when code includes webhook string', () => {
        context.config = {
          language: 'javaScript',
          jsCode: '// Process webhook response\nconst data = items[0].json.data; return [{json: {data}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'invalid_value',
          property: 'jsCode',
          message: 'Webhook data is nested under .body property',
          suggestion: 'Use items[0].json.body.fieldName instead of items[0].json.fieldName for webhook data'
        });
      });

      it('does not suggest JMESPath backticks when $jmespath only appears in a string', () => {
        context.config = { language: 'javaScript', jsCode: 'return [{json: {note: "see $jmespath docs"}}];' };
        NodeSpecificValidators.validateCode(context);
        expect(context.suggestions.some(s => s.includes('JMESPath'))).toBe(false);
      });

      it('should error on JMESPath numeric literals without backticks', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const filtered = $jmespath(data, "[?age >= 18]"); return [{json: {filtered}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'jsCode',
          message: 'JMESPath literal 18 must be wrapped in backticks',
          fix: 'Write >= `18`'
        });
      });
    });

    describe('code security', () => {
      it('should warn about eval usage', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const result = eval("1 + 1"); return [{json: {result}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'security',
          message: 'Avoid eval() - it\'s a security risk',
          suggestion: 'Use safer alternatives or built-in functions'
        });
      });

      it('should warn about Function constructor', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const fn = new Function("return 1"); return [{json: {result: fn()}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'security',
          message: 'Avoid Function constructor - use regular functions',
          suggestion: 'Use safer alternatives or built-in functions'
        });
      });

      it('should warn about unavailable modules', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const axios = require("axios"); return [{json: {}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'security',
          message: 'Cannot require(\'axios\') - only built-in Node.js modules are available',
          suggestion: 'Available modules: crypto, util, querystring, url, buffer'
        });
      });

      it('should warn about dynamic require', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const module = require(moduleName); return [{json: {}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'security',
          message: 'Dynamic require() not supported',
          suggestion: 'Use static require with string literals: require("crypto")'
        });
      });

      it('should recommend built-in Crypto node for createHash without require', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const hash = crypto.createHash("sha256"); return [{json: {hash}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        const warning = context.warnings.find(
          w => w.type === 'invalid_value' && w.message === 'Using crypto without require statement'
        );
        expect(warning).toBeDefined();
        expect(warning?.suggestion).toContain('Crypto node');
        expect(warning?.suggestion).toContain('nodes-base.crypto');
        expect(warning?.suggestion).toContain('N8N_RUNNERS_ALLOWED_BUILT_IN_MODULES');
      });

      it('should recommend built-in Crypto node for createHmac without require', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const mac = crypto.createHmac("sha256", "secret").update("msg").digest("hex"); return [{json: {mac}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const warning = context.warnings.find(
          w => w.type === 'invalid_value' && w.message === 'Using crypto without require statement'
        );
        expect(warning?.suggestion).toContain('Crypto node');
        expect(warning?.suggestion).toContain('N8N_RUNNERS_ALLOWED_BUILT_IN_MODULES');
      });

      it('should recommend built-in Crypto node for createSign and standalone crypto.sign without require', () => {
        for (const jsCode of [
          'const signer = crypto.createSign("SHA256"); return [{json: {signer}}];',
          'const sig = crypto.sign("sha256", Buffer.from("msg"), privateKey); return [{json: {sig}}];'
        ]) {
          context.warnings = [];
          context.config = { language: 'javaScript', jsCode };

          NodeSpecificValidators.validateCode(context);

          const warning = context.warnings.find(
            w => w.type === 'invalid_value' && w.message === 'Using crypto without require statement'
          );
          expect(warning?.suggestion).toContain('Crypto node');
          expect(warning?.suggestion).toContain('nodes-base.crypto');
        }
      });

      it('should recommend built-in Crypto node for randomBytes, randomUUID, and randomInt without require', () => {
        for (const jsCode of [
          'const buf = randomBytes(16).toString("hex"); return [{json: {buf}}];',
          'const id = randomUUID(); return [{json: {id}}];',
          'const n = crypto.randomInt(1, 100); return [{json: {n}}];'
        ]) {
          context.warnings = [];
          context.config = { language: 'javaScript', jsCode };

          NodeSpecificValidators.validateCode(context);

          const warning = context.warnings.find(
            w => w.type === 'invalid_value' && w.message === 'Using crypto without require statement'
          );
          expect(warning?.suggestion).toContain('Crypto node');
          expect(warning?.suggestion).toContain('N8N_RUNNERS_ALLOWED_BUILT_IN_MODULES');
        }
      });

      it('should keep Code node guidance for createCipheriv without recommending Crypto node', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const cipher = crypto.createCipheriv("aes-256-gcm", key, iv); return [{json: {cipher}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const warning = context.warnings.find(
          w => w.type === 'invalid_value' && w.message === 'Using crypto without require statement'
        );
        expect(warning).toBeDefined();
        expect(warning?.suggestion).toContain('require("crypto")');
        expect(warning?.suggestion).toContain('N8N_RUNNERS_ALLOWED_BUILT_IN_MODULES');
        expect(warning?.suggestion).not.toContain('Prefer the built-in Crypto node');
      });

      it('should keep Code node guidance for verify / createVerify without recommending Crypto node', () => {
        for (const jsCode of [
          'const verifier = crypto.createVerify("SHA256"); return [{json: {verifier}}];',
          'const ok = crypto.verify("sha256", data, pubKey, sig); return [{json: {ok}}];'
        ]) {
          context.warnings = [];
          context.config = { language: 'javaScript', jsCode };

          NodeSpecificValidators.validateCode(context);

          const warning = context.warnings.find(
            w => w.type === 'invalid_value' && w.message === 'Using crypto without require statement'
          );
          expect(warning?.suggestion).toContain('require("crypto")');
          expect(warning?.suggestion).toContain('N8N_RUNNERS_ALLOWED_BUILT_IN_MODULES');
          expect(warning?.suggestion).not.toContain('Prefer the built-in Crypto node');
        }
      });

      it('should keep Code node guidance for pbkdf2, scrypt, and timingSafeEqual', () => {
        for (const jsCode of [
          'const derived = crypto.pbkdf2Sync("pw", "salt", 100000, 32, "sha512"); return [{json: {derived}}];',
          'const derived = crypto.scryptSync("pw", "salt", 64); return [{json: {derived}}];',
          'const eq = crypto.timingSafeEqual(a, b); return [{json: {eq}}];'
        ]) {
          context.warnings = [];
          context.config = { language: 'javaScript', jsCode };

          NodeSpecificValidators.validateCode(context);

          const warning = context.warnings.find(
            w => w.type === 'invalid_value' && w.message === 'Using crypto without require statement'
          );
          expect(warning?.suggestion).toContain('require("crypto")');
          expect(warning?.suggestion).not.toContain('Prefer the built-in Crypto node');
        }
      });

      it('should keep Code node guidance for generic, low-level algorithm control, or mixed native+advanced crypto usage', () => {
        for (const jsCode of [
          'const ciphers = crypto.getCiphers(); return [{json: {ciphers}}];',
          'const algos = crypto.getHashes(); const h = crypto.createHash(algos[0]).update("a").digest("hex"); return [{json: {h}}];',
          'const h = crypto.createHash("sha256").update("a").digest(); const ok = crypto.timingSafeEqual(h, expected); return [{json: {ok}}];',
          'const jwtSig = crypto.sign("sha256", Buffer.from(jwtPayload), privateKey); return [{json: {jwtSig}}];',
          'const jwsDigest = crypto.createHash("sha256").update(jwsHeader).digest("hex"); return [{json: {jwsDigest}}];'
        ]) {
          context.warnings = [];
          context.config = { language: 'javaScript', jsCode };

          NodeSpecificValidators.validateCode(context);

          const warning = context.warnings.find(
            w => w.type === 'invalid_value' && w.message === 'Using crypto without require statement'
          );
          expect(warning?.suggestion).toContain('require("crypto")');
          expect(warning?.suggestion).not.toContain('Prefer the built-in Crypto node');
        }
      });

      it('should not misclassify plain strings or comments mentioning JWT/JWS as custom JWT crypto flows', () => {
        context.config = {
          language: 'javaScript',
          jsCode: '// hash a jwt string\nconst hash = crypto.createHash("sha256").update("jwt-jws").digest("hex"); return [{json: {hash}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const warning = context.warnings.find(
          w => w.type === 'invalid_value' && w.message === 'Using crypto without require statement'
        );
        expect(warning?.suggestion).toContain('Crypto node');
        expect(warning?.suggestion).toContain('nodes-base.crypto');
      });

      it('should not produce a missing-require warning when require("crypto") or require("node:crypto") is already present', () => {
        for (const jsCode of [
          'const crypto = require("crypto"); const hash = crypto.createHash("sha256").update("x").digest("hex"); return [{json: {hash}}];',
          'const crypto = require("node:crypto"); const hash = crypto.createHash("sha256").update("x").digest("hex"); return [{json: {hash}}];',
          'const crypto = require(/* built-in */ "crypto" /* end */); const hash = crypto.createHash("sha256").update("x").digest("hex"); return [{json: {hash}}];',
          'const out = `${require("crypto").createHash("sha256").update("x").digest("hex")}`; const extra = crypto.createHash("sha256").update(out).digest("hex"); return [{json: {extra}}];'
        ]) {
          context.errors = [];
          context.warnings = [];
          context.config = { language: 'javaScript', jsCode };

          NodeSpecificValidators.validateCode(context);

          expect(context.errors).toEqual([]);
          expect(context.warnings.some(w => w.message === 'Using crypto without require statement')).toBe(false);
        }
      });

      it('should still recommend Crypto node when another module like util or buffer is required instead of crypto', () => {
        for (const jsCode of [
          'const util = require("util"); const hash = crypto.createHash("sha256").update("x").digest("hex"); return [{json: {hash}}];',
          'const { Buffer } = require("buffer"); const hash = crypto.createHash("sha256").update(Buffer.from("x")).digest("hex"); return [{json: {hash}}];'
        ]) {
          context.warnings = [];
          context.config = { language: 'javaScript', jsCode };

          NodeSpecificValidators.validateCode(context);

          const warning = context.warnings.find(
            w => w.type === 'invalid_value' && w.message === 'Using crypto without require statement'
          );
          expect(warning).toBeDefined();
          expect(warning?.suggestion).toContain('Crypto node');
          expect(warning?.suggestion).toContain('nodes-base.crypto');
        }
      });

      it('should not treat require("crypto") inside comments, strings, or regex literals as an actual crypto import', () => {
        for (const jsCode of [
          '// const crypto = require("crypto");\nconst hash = crypto.createHash("sha256").update("x").digest("hex"); return [{json: {hash}}];',
          '/* require("crypto") */\nconst hash = crypto.createHash("sha256").update("x").digest("hex"); return [{json: {hash}}];',
          'const note = "const crypto = require(\'crypto\')"; const hash = crypto.createHash("sha256").update(note).digest("hex"); return [{json: {hash}}];',
          'const re = /require(\'crypto\')/; const hash = crypto.createHash("sha256").update(String(re)).digest("hex"); return [{json: {hash}}];'
        ]) {
          context.warnings = [];
          context.config = { language: 'javaScript', jsCode };

          NodeSpecificValidators.validateCode(context);

          const warning = context.warnings.find(
            w => w.type === 'invalid_value' && w.message === 'Using crypto without require statement'
          );
          expect(warning).toBeDefined();
          expect(warning?.suggestion).toContain('Crypto node');
          expect(warning?.suggestion).toContain('nodes-base.crypto');
        }
      });

      it('should not apply JavaScript crypto require steering to Python code nodes', () => {
        context.config = {
          language: 'python',
          pythonCode: 'import hashlib\nreturn [{"json": {"h": hashlib.sha256(b"x").hexdigest()}}]'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings.some(w => w.message === 'Using crypto without require statement')).toBe(false);
      });

      it('should warn about file system access', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const fs = require("fs"); return [{json: {}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'security',
          message: 'File system and process access not available in Code nodes',
          suggestion: 'Use other n8n nodes for file operations (e.g., Read/Write Files node)'
        });
      });
    });

    describe('mode-specific validation', () => {
      it('should warn about items usage in single-item mode', () => {
        context.config = {
          mode: 'runOnceForEachItem',
          language: 'javaScript',
          jsCode: 'const allItems = items.length; return [{json: {count: allItems}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          message: 'In "Run Once for Each Item" mode, use $json instead of items array',
          suggestion: 'Access current item data with $json.fieldName'
        });
      });

      it('should warn about $json usage without single-item mode', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const name = $json.name; return [{json: {name}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          message: '$json only works in "Run Once for Each Item" mode',
          suggestion: 'Either set mode: "runOnceForEachItem" or use items[0].json'
        });
      });
    });

    describe('error handling', () => {
      it('should suggest error handling for complex code', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'a'.repeat(101) + '\nreturn [{json: {}}];'
        };
        
        NodeSpecificValidators.validateCode(context);
        
        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          property: 'errorHandling',
          message: 'Code nodes can throw errors - consider error handling',
          suggestion: 'Add onError: "continueRegularOutput" to handle errors gracefully'
        });

        expect(context.autofix.onError).toBe('continueRegularOutput');
      });
    });
  });

  describe('validateSet', () => {
    it('should not warn when Set v3 has populated assignments', () => {
      context.config = {
        mode: 'manual',
        assignments: {
          assignments: [
            { id: '1', name: 'status', value: 'active', type: 'string' }
          ]
        }
      };

      NodeSpecificValidators.validateSet(context);

      const fieldWarnings = context.warnings.filter(w => w.message.includes('no fields configured'));
      expect(fieldWarnings).toHaveLength(0);
    });

    it('should not warn when Set v2 has populated values', () => {
      context.config = {
        mode: 'manual',
        values: {
          string: [{ name: 'field', value: 'val' }]
        }
      };

      NodeSpecificValidators.validateSet(context);

      const fieldWarnings = context.warnings.filter(w => w.message.includes('no fields configured'));
      expect(fieldWarnings).toHaveLength(0);
    });

    it('should warn when Set v3 has empty assignments array', () => {
      context.config = {
        mode: 'manual',
        assignments: { assignments: [] }
      };

      NodeSpecificValidators.validateSet(context);

      const fieldWarnings = context.warnings.filter(w => w.message.includes('no fields configured'));
      expect(fieldWarnings).toHaveLength(1);
    });

    it('should warn when Set manual mode has no values or assignments', () => {
      context.config = {
        mode: 'manual'
      };

      NodeSpecificValidators.validateSet(context);

      const fieldWarnings = context.warnings.filter(w => w.message.includes('no fields configured'));
      expect(fieldWarnings).toHaveLength(1);
    });

    it('should not warn when Set manual mode has jsonOutput', () => {
      context.config = {
        mode: 'manual',
        jsonOutput: '{"key":"value"}'
      };

      NodeSpecificValidators.validateSet(context);

      const fieldWarnings = context.warnings.filter(w => w.message.includes('no fields configured'));
      expect(fieldWarnings).toHaveLength(0);
    });
  });

  describe('validateAIAgent', () => {
    let context: NodeValidationContext;

    beforeEach(() => {
      context = {
        config: {},
        errors: [],
        warnings: [],
        suggestions: [],
        autofix: {}
      };
    });

    describe('prompt configuration', () => {
      it('should require text when promptType is "define"', () => {
        context.config.promptType = 'define';
        context.config.text = '';

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'text',
          message: 'Custom prompt text is required when promptType is "define"',
          fix: 'Provide a custom prompt in the text field, or change promptType to "auto"'
        });
      });

      it('should not require text when promptType is "auto"', () => {
        context.config.promptType = 'auto';

        NodeSpecificValidators.validateAIAgent(context);

        const textErrors = context.errors.filter(e => e.property === 'text');
        expect(textErrors).toHaveLength(0);
      });

      it('should accept valid text with promptType "define"', () => {
        context.config.promptType = 'define';
        context.config.text = 'You are a helpful assistant that analyzes data.';

        NodeSpecificValidators.validateAIAgent(context);

        const textErrors = context.errors.filter(e => e.property === 'text');
        expect(textErrors).toHaveLength(0);
      });

      it('should reject whitespace-only text with promptType "define"', () => {
        // Edge case: Text is only whitespace
        context.config.promptType = 'define';
        context.config.text = '   \n\t  ';

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'text',
          message: 'Custom prompt text is required when promptType is "define"',
          fix: 'Provide a custom prompt in the text field, or change promptType to "auto"'
        });
      });

      it('should accept very long text with promptType "define"', () => {
        // Edge case: Very long prompt text (common for complex AI agents)
        context.config.promptType = 'define';
        context.config.text = 'You are a helpful assistant. '.repeat(100); // 3200 characters

        NodeSpecificValidators.validateAIAgent(context);

        const textErrors = context.errors.filter(e => e.property === 'text');
        expect(textErrors).toHaveLength(0);
      });

      it('should handle undefined text with promptType "define"', () => {
        // Edge case: Text is undefined
        context.config.promptType = 'define';
        context.config.text = undefined;

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'text',
          message: 'Custom prompt text is required when promptType is "define"',
          fix: 'Provide a custom prompt in the text field, or change promptType to "auto"'
        });
      });

      it('should handle null text with promptType "define"', () => {
        // Edge case: Text is null
        context.config.promptType = 'define';
        context.config.text = null;

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.errors).toContainEqual({
          type: 'missing_required',
          property: 'text',
          message: 'Custom prompt text is required when promptType is "define"',
          fix: 'Provide a custom prompt in the text field, or change promptType to "auto"'
        });
      });
    });

    describe('system message validation', () => {
      it('should suggest adding system message when missing', () => {
        context.config = {};

        NodeSpecificValidators.validateAIAgent(context);

        // Should contain a suggestion about system message
        const hasSysMessageSuggestion = context.suggestions.some(s =>
          s.toLowerCase().includes('system message')
        );
        expect(hasSysMessageSuggestion).toBe(true);
      });

      it('should warn when system message is too short', () => {
        context.config.systemMessage = 'Help';

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.warnings).toContainEqual({
          type: 'inefficient',
          property: 'systemMessage',
          message: 'System message is very short (< 20 characters)',
          suggestion: 'Consider a more detailed system message to guide the agent\'s behavior'
        });
      });

      it('should accept adequate system message', () => {
        context.config.systemMessage = 'You are a helpful assistant that analyzes customer feedback.';

        NodeSpecificValidators.validateAIAgent(context);

        const systemWarnings = context.warnings.filter(w => w.property === 'systemMessage');
        expect(systemWarnings).toHaveLength(0);
      });

      it('should suggest adding system message when empty string', () => {
        // Edge case: Empty string system message
        context.config.systemMessage = '';

        NodeSpecificValidators.validateAIAgent(context);

        // Should contain a suggestion about system message
        const hasSysMessageSuggestion = context.suggestions.some(s =>
          s.toLowerCase().includes('system message')
        );
        expect(hasSysMessageSuggestion).toBe(true);
      });

      it('should suggest adding system message when whitespace only', () => {
        // Edge case: Whitespace-only system message
        context.config.systemMessage = '   \n\t  ';

        NodeSpecificValidators.validateAIAgent(context);

        // Should contain a suggestion about system message
        const hasSysMessageSuggestion = context.suggestions.some(s =>
          s.toLowerCase().includes('system message')
        );
        expect(hasSysMessageSuggestion).toBe(true);
      });

      it('should accept very long system messages', () => {
        // Edge case: Very long system message (>1000 chars) for complex agents
        context.config.systemMessage = 'You are a highly specialized assistant. '.repeat(30); // ~1260 chars

        NodeSpecificValidators.validateAIAgent(context);

        const systemWarnings = context.warnings.filter(w => w.property === 'systemMessage');
        expect(systemWarnings).toHaveLength(0);
      });

      it('should handle system messages with special characters', () => {
        // Edge case: System message with special characters, emojis, unicode
        context.config.systemMessage = 'You are an assistant 🤖 that handles data with special chars: @#$%^&*(){}[]|\\/<>~`';

        NodeSpecificValidators.validateAIAgent(context);

        const systemWarnings = context.warnings.filter(w => w.property === 'systemMessage');
        expect(systemWarnings).toHaveLength(0);
      });

      it('should handle system messages with newlines and formatting', () => {
        // Edge case: Multi-line system message with formatting
        context.config.systemMessage = `You are a helpful assistant.

Your responsibilities include:
1. Analyzing customer feedback
2. Generating reports
3. Providing insights

Always be professional and concise.`;

        NodeSpecificValidators.validateAIAgent(context);

        const systemWarnings = context.warnings.filter(w => w.property === 'systemMessage');
        expect(systemWarnings).toHaveLength(0);
      });

      it('should warn about exactly 19 character system message', () => {
        // Edge case: Just under the 20 character threshold
        context.config.systemMessage = 'Be a good assistant'; // 19 chars

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.warnings).toContainEqual({
          type: 'inefficient',
          property: 'systemMessage',
          message: 'System message is very short (< 20 characters)',
          suggestion: 'Consider a more detailed system message to guide the agent\'s behavior'
        });
      });

      it('should not warn about exactly 20 character system message', () => {
        // Edge case: Exactly at the 20 character threshold
        context.config.systemMessage = 'Be a great assistant'; // 20 chars

        NodeSpecificValidators.validateAIAgent(context);

        const systemWarnings = context.warnings.filter(w => w.property === 'systemMessage');
        expect(systemWarnings).toHaveLength(0);
      });
    });

    describe('maxIterations validation', () => {
      it('should reject invalid maxIterations values', () => {
        context.config.maxIterations = -5;

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'maxIterations',
          message: 'maxIterations must be a positive number',
          fix: 'Set maxIterations to a value >= 1 (e.g., 10)'
        });
      });

      it('should warn about very high maxIterations', () => {
        context.config.maxIterations = 100;

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.warnings).toContainEqual(
          expect.objectContaining({
            type: 'inefficient',
            property: 'maxIterations'
          })
        );
      });

      it('should accept reasonable maxIterations', () => {
        context.config.maxIterations = 15;

        NodeSpecificValidators.validateAIAgent(context);

        const maxIterErrors = context.errors.filter(e => e.property === 'maxIterations');
        expect(maxIterErrors).toHaveLength(0);
      });

      it('should reject maxIterations of 0', () => {
        // Edge case: Zero iterations is invalid
        context.config.maxIterations = 0;

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'maxIterations',
          message: 'maxIterations must be a positive number',
          fix: 'Set maxIterations to a value >= 1 (e.g., 10)'
        });
      });

      it('should accept maxIterations of 1', () => {
        // Edge case: Minimum valid value
        context.config.maxIterations = 1;

        NodeSpecificValidators.validateAIAgent(context);

        const maxIterErrors = context.errors.filter(e => e.property === 'maxIterations');
        expect(maxIterErrors).toHaveLength(0);
      });

      it('should warn about maxIterations of 51', () => {
        // Edge case: Just above the threshold (50)
        context.config.maxIterations = 51;

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.warnings).toContainEqual(
          expect.objectContaining({
            type: 'inefficient',
            property: 'maxIterations',
            message: expect.stringContaining('51')
          })
        );
      });

      it('should handle extreme maxIterations values', () => {
        // Edge case: Very large number
        context.config.maxIterations = Number.MAX_SAFE_INTEGER;

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.warnings).toContainEqual(
          expect.objectContaining({
            type: 'inefficient',
            property: 'maxIterations'
          })
        );
      });

      it('should reject NaN maxIterations', () => {
        // Edge case: Not a number
        context.config.maxIterations = 'invalid';

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'maxIterations',
          message: 'maxIterations must be a positive number',
          fix: 'Set maxIterations to a value >= 1 (e.g., 10)'
        });
      });

      it('should reject negative decimal maxIterations', () => {
        // Edge case: Negative decimal
        context.config.maxIterations = -0.5;

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.errors).toContainEqual({
          type: 'invalid_value',
          property: 'maxIterations',
          message: 'maxIterations must be a positive number',
          fix: 'Set maxIterations to a value >= 1 (e.g., 10)'
        });
      });
    });

    describe('error handling', () => {
      it('should suggest error handling when not configured', () => {
        context.config = {};

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.warnings).toContainEqual({
          type: 'best_practice',
          property: 'errorHandling',
          message: 'AI models can fail due to API limits, rate limits, or invalid responses',
          suggestion: 'Add onError: "continueRegularOutput" with retryOnFail for resilience'
        });

        expect(context.autofix).toMatchObject({
          onError: 'continueRegularOutput',
          retryOnFail: true,
          maxTries: 2,
          waitBetweenTries: 5000
        });
      });

      it('should warn about deprecated continueOnFail', () => {
        context.config.continueOnFail = true;

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.warnings).toContainEqual({
          type: 'deprecated',
          property: 'continueOnFail',
          message: 'continueOnFail is deprecated. Use onError instead',
          suggestion: 'Replace with onError: "continueRegularOutput" or "stopWorkflow"'
        });
      });
    });

    describe('output parser and fallback warnings', () => {
      it('should warn when output parser is enabled', () => {
        context.config.hasOutputParser = true;

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.warnings).toContainEqual(
          expect.objectContaining({
            property: 'hasOutputParser'
          })
        );
      });

      it('should warn when fallback model is enabled', () => {
        context.config.needsFallback = true;

        NodeSpecificValidators.validateAIAgent(context);

        expect(context.warnings).toContainEqual(
          expect.objectContaining({
            property: 'needsFallback'
          })
        );
      });
    });
  });

  describe('false-positive audit fixes', () => {
    describe('Code node language field resolution', () => {
      it('should read pythonCode when language is pythonNative', () => {
        context.config = {
          language: 'pythonNative',
          pythonCode: 'return [{"json": {"count": len(_items)}}]'
        };

        NodeSpecificValidators.validateCode(context);

        const emptyErrors = context.errors.filter(e => e.message === 'Code cannot be empty');
        expect(emptyErrors).toHaveLength(0);
      });

      it('should run Python-specific checks for pythonNative code', () => {
        context.config = {
          language: 'pythonNative',
          pythonCode: 'data = _input.all()\nreturn [{"json": {"ok": True}}]'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          property: 'pythonCode',
          message: '_input does not exist in native Python - it was removed with the Pyodide runtime'
        }));
      });

      it('should still error on empty pythonNative code against the pythonCode field', () => {
        context.config = {
          language: 'pythonNative',
          pythonCode: ''
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          property: 'pythonCode',
          message: 'Code cannot be empty'
        }));
      });
    });

    describe('bare object return in runOnceForAllItems (n8n auto-wraps)', () => {
      it('should not error on a bare object return', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const html = items[0].json.html;\nreturn { success: true, html };'
        };

        NodeSpecificValidators.validateCode(context);

        const returnErrors = context.errors.filter(e => e.message === 'Return value must be an array of objects');
        expect(returnErrors).toHaveLength(0);
      });

      it('should not error on a bare object return in explicit runOnceForAllItems mode', () => {
        context.config = {
          language: 'javaScript',
          mode: 'runOnceForAllItems',
          jsCode: 'return {status: "ok"};'
        };

        NodeSpecificValidators.validateCode(context);

        const returnErrors = context.errors.filter(e => e.message === 'Return value must be an array of objects');
        expect(returnErrors).toHaveLength(0);
      });

      it('should still error on primitive top-level returns', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'return "success";'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          message: 'Cannot return primitive values directly'
        }));
      });
    });

    describe('nested template literal interpolation', () => {
      it('should find the top-level return when nested template literals are used', () => {
        context.config = {
          language: 'javaScript',
          jsCode: [
            'const risks = items.map(i => i.json.risk);',
            "const lines = `${risks.map((r, i) => `${i + 1}. Don't ignore: ${r}`).join('\\n')}`;",
            'return [{ json: { lines } }];',
          ].join('\n')
        };

        NodeSpecificValidators.validateCode(context);

        const missingReturn = context.errors.filter(e => e.message === 'Code must return data for the next node');
        expect(missingReturn).toHaveLength(0);
      });

      it('should not treat a return inside an interpolated arrow body as top-level', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const s = `${(() => { return 1; })()}`;\nreturn [{json: {s}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const primitiveErrors = context.errors.filter(e => e.message === 'Cannot return primitive values directly');
        expect(primitiveErrors).toHaveLength(0);
      });

      it('should still require a return when code with nested template literals lacks one', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const t = `a${[1, 2].map(n => `${n}`).join(",")}b`;\nconsole.log(t);'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          message: 'Code must return data for the next node'
        }));
      });
    });

    describe('expression syntax check is string-aware', () => {
      it('should not error when {{ }} appears inside a string literal', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const html = items[0].json.template.replace("{{ACCENT_COLOR}}", "#fff");\nreturn [{json: {html}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const exprErrors = context.errors.filter(e => e.message === 'Expression syntax {{...}} is not valid in Code nodes');
        expect(exprErrors).toHaveLength(0);
      });

      it('should not error when {{ }} appears inside a prompt payload string', () => {
        context.config = {
          language: 'javaScript',
          jsCode: "const prompt = 'Respond with {{ \"status\": \"ok\" }} exactly';\nreturn [{json: {prompt}}];"
        };

        NodeSpecificValidators.validateCode(context);

        const exprErrors = context.errors.filter(e => e.message === 'Expression syntax {{...}} is not valid in Code nodes');
        expect(exprErrors).toHaveLength(0);
      });

      it('should not error when {{ }} appears inside a Python string', () => {
        context.config = {
          language: 'python',
          pythonCode: 'template = "Hello {{ name }}"\nreturn [{"json": {"template": template}}]'
        };

        NodeSpecificValidators.validateCode(context);

        const exprErrors = context.errors.filter(e => e.message === 'Expression syntax {{...}} is not valid in Code nodes');
        expect(exprErrors).toHaveLength(0);
      });

      it('should still error on real {{ }} expression syntax outside strings', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const name = {{$json.name}}; return [{json: {name}}];'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          message: 'Expression syntax {{...}} is not valid in Code nodes'
        }));
      });
    });

    describe('invalid $ usage check is string/regex-aware', () => {
      it('should not warn about a regex end anchor $', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const ok = /^(disabled|not_applicable|skipped)$/i.test(items[0].json.status);\nreturn [{json: {ok}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const dollarWarnings = context.warnings.filter(w => w.message === 'Invalid $ usage detected');
        expect(dollarWarnings).toHaveLength(0);
      });

      it('should not warn about $ inside string literals', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const price = items[0].json.total + " costs $5.00";\nreturn [{json: {price}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const dollarWarnings = context.warnings.filter(w => w.message === 'Invalid $ usage detected');
        expect(dollarWarnings).toHaveLength(0);
      });

      it('should still warn about a dangling $ even when template literals are present', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const label = `v${1 + 1}`;\nconst value = $;\nreturn [{json: {value, label}}];'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: 'Invalid $ usage detected'
        }));
      });
    });

    describe('helpers prefix check excludes member access', () => {
      it('should not warn about this.helpers usage', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const buffer = await this.helpers.getBinaryDataBuffer(0, "data");\nreturn [{json: {size: buffer.length}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const helperWarnings = context.warnings.filter(w => w.message === 'Use $helpers not helpers');
        expect(helperWarnings).toHaveLength(0);
      });

      it('should still warn on a truly bare helpers. reference', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const result = helpers.httpRequest({url: "https://example.com"});\nreturn [{json: {result}}];'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: 'Use $helpers not helpers'
        }));
      });
    });

    describe('fs/path security warning requires real module usage', () => {
      it('should not warn about a data field named path', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const path = items[0].json.path;\nconst parts = path.split("/");\nreturn [{json: {parts}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const fsWarnings = context.warnings.filter(w => w.message === 'File system and process access not available in Code nodes');
        expect(fsWarnings).toHaveLength(0);
      });

      it('should still warn on fs member access', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const data = fs.readFileSync("/tmp/x.txt");\nreturn [{json: {data}}];'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: 'File system and process access not available in Code nodes'
        }));
      });

      it('should still warn on require of path module', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const path = require("path");\nreturn [{json: {dir: path.dirname("/a/b")}}];'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: 'File system and process access not available in Code nodes'
        }));
      });

      it('should warn on dynamic import of fs', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const fs = await import("fs");\nreturn [{json: {}}];'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: 'File system and process access not available in Code nodes'
        }));
      });

      it('should warn on dynamic import of child_process', () => {
        context.config = {
          language: 'javaScript',
          jsCode: "const cp = import('child_process');\nreturn [{json: {}}];"
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: 'File system and process access not available in Code nodes'
        }));
      });
    });

    describe('eval/exec/Function security warnings require bare calls', () => {
      it('should not warn about regex.exec()', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const m = /(\\d+)/.exec(items[0].json.text);\nreturn [{json: {m}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const execWarnings = context.warnings.filter(w => w.message.includes('Avoid exec()'));
        expect(execWarnings).toHaveLength(0);
      });

      it('should not warn about identifiers that merely end in eval or Function', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const data = retrieval(items);\nconst fn = getUserFunction();\nreturn [{json: {data, fn}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const evalWarnings = context.warnings.filter(w => w.message.includes('Avoid eval()'));
        const fnWarnings = context.warnings.filter(w => w.message.includes('Avoid Function constructor'));
        expect(evalWarnings).toHaveLength(0);
        expect(fnWarnings).toHaveLength(0);
      });

      it('should still warn on a bare exec() call', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'exec("ls -la");\nreturn [{json: {}}];'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: expect.stringContaining('Avoid exec()')
        }));
      });

      it('should not warn when eval/exec appear only inside string literals', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const prompt = "Never call eval( or exec( in generated code";\nreturn [{json: {prompt}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const securityWarnings = context.warnings.filter(w =>
          w.message.includes('Avoid eval()') || w.message.includes('Avoid exec()'));
        expect(securityWarnings).toHaveLength(0);
      });

      it('should warn about eval() inside template-literal interpolation code', () => {
        context.config = {
          language: 'javaScript',
          // eslint-disable-next-line no-template-curly-in-string
          jsCode: 'const out = `result: ${eval(items[0].json.expr)}`;\nreturn [{json: {out}}];'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: expect.stringContaining('Avoid eval()')
        }));
      });

      it('should warn about window.eval()', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const result = window.eval(items[0].json.code);\nreturn [{json: {result}}];'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: expect.stringContaining('Avoid eval()')
        }));
      });

      it('should warn about globalThis.Function()', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const fn = globalThis.Function("return 1");\nreturn [{json: {result: fn()}}];'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: expect.stringContaining('Avoid Function constructor')
        }));
      });
    });

    describe('n8n variable checks scan inside function bodies', () => {
      it('should warn on a bare helpers. reference inside a .map callback', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'return $input.all().map(item => {\n  const r = helpers.httpRequest({url: "https://example.com"});\n  return {json: r};\n});'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: 'Use $helpers not helpers'
        }));
      });

      it('should error on {{ }} expression syntax inside a callback body', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'return $input.all().map(item => {\n  const v = {{ item.json.count }};\n  return {json: {v}};\n});'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          message: 'Expression syntax {{...}} is not valid in Code nodes'
        }));
      });

      it('should not error on {{ }} inside a callback string literal', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'return $input.all().map(item => {\n  const label = "Hello {{$json.name}}";\n  return {json: {label}};\n});'
        };

        NodeSpecificValidators.validateCode(context);

        const exprErrors = context.errors.filter(e => e.message === 'Expression syntax {{...}} is not valid in Code nodes');
        expect(exprErrors).toHaveLength(0);
      });

      it('should not warn about a regex end anchor $ inside a callback', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'return $input.all().filter(item => {\n  return /end$/.test(item.json.status);\n}).map(item => ({json: item.json}));'
        };

        NodeSpecificValidators.validateCode(context);

        const dollarWarnings = context.warnings.filter(w => w.message === 'Invalid $ usage detected');
        expect(dollarWarnings).toHaveLength(0);
      });

      it('should scan template-literal interpolation code inside a callback', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'return $input.all().map(item => {\n  const url = `https://api/${helpers.buildPath(item)}`;\n  return {json: {url}};\n});'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: 'Use $helpers not helpers'
        }));
      });
    });

    describe('SQL keyword checks match statement positions', () => {
      it('should not error on identifiers containing drop', () => {
        context.config = {
          operation: 'execute',
          query: 'SELECT dropdown, drop_off_date FROM rides WHERE id = 1'
        };

        NodeSpecificValidators.validatePostgres(context);

        const dropErrors = context.errors.filter(e => e.message.includes('DROP operations'));
        expect(dropErrors).toHaveLength(0);
      });

      it('should not error on a deleted_at column read without WHERE', () => {
        context.config = {
          operation: 'execute',
          query: 'SELECT deleted_at FROM logs'
        };

        NodeSpecificValidators.validatePostgres(context);

        const deleteErrors = context.errors.filter(e => e.message.includes('DELETE query without WHERE'));
        expect(deleteErrors).toHaveLength(0);
      });

      it('should downgrade DELETE without WHERE to a warning when the query is an expression', () => {
        context.config = {
          operation: 'execute',
          query: 'DELETE FROM {{ $json.table }}'
        };

        NodeSpecificValidators.validatePostgres(context);

        const deleteErrors = context.errors.filter(e => e.message.includes('DELETE query without WHERE'));
        expect(deleteErrors).toHaveLength(0);
        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: expect.stringContaining('DELETE query without WHERE')
        }));
      });

      it('should downgrade DROP to a warning when the query is an expression', () => {
        context.config = {
          operation: 'execute',
          query: '=DROP TABLE {{ $json.name }}'
        };

        NodeSpecificValidators.validatePostgres(context);

        const dropErrors = context.errors.filter(e => e.message.includes('DROP operations'));
        expect(dropErrors).toHaveLength(0);
        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: expect.stringContaining('DROP operations')
        }));
      });

      it('should still error on a literal DROP statement', () => {
        context.config = {
          operation: 'execute',
          query: 'DROP TABLE users'
        };

        NodeSpecificValidators.validatePostgres(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          message: 'DROP operations are extremely dangerous and will permanently delete database objects'
        }));
      });

      it('should still error on a literal DELETE without WHERE', () => {
        context.config = {
          operation: 'execute',
          query: 'DELETE FROM users'
        };

        NodeSpecificValidators.validatePostgres(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          message: 'DELETE query without WHERE clause will delete all records'
        }));
      });

      it('should not warn on an update column read without WHERE', () => {
        context.config = {
          operation: 'execute',
          query: 'SELECT last_update FROM tasks'
        };

        NodeSpecificValidators.validatePostgres(context);

        const updateWarnings = context.warnings.filter(w => w.message.includes('UPDATE query without WHERE'));
        expect(updateWarnings).toHaveLength(0);
      });

      it('should not warn about a truncated_at column read', () => {
        context.config = {
          operation: 'execute',
          query: 'SELECT truncated_at FROM logs'
        };

        NodeSpecificValidators.validatePostgres(context);

        const truncateWarnings = context.warnings.filter(w => w.message.includes('TRUNCATE will remove all data'));
        expect(truncateWarnings).toHaveLength(0);
      });

      it('should still warn on a literal UPDATE without WHERE', () => {
        context.config = {
          operation: 'execute',
          query: 'UPDATE users SET active = true'
        };

        NodeSpecificValidators.validatePostgres(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: 'UPDATE query without WHERE clause will update all records'
        }));
      });

      it('should still warn on a literal TRUNCATE statement', () => {
        context.config = {
          operation: 'execute',
          query: 'TRUNCATE TABLE users'
        };

        NodeSpecificValidators.validatePostgres(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          message: 'TRUNCATE will remove all data from the table'
        }));
      });
    });

    describe('expression-valued JSON fields skip JSON.parse validation', () => {
      it('should not error when a MongoDB find query is an n8n expression', () => {
        context.config = {
          operation: 'find',
          collection: 'users',
          query: '={{ JSON.stringify($json.filter) }}'
        };

        NodeSpecificValidators.validateMongoDB(context);

        const queryErrors = context.errors.filter(e => e.message === 'Query must be valid JSON');
        expect(queryErrors).toHaveLength(0);
      });

      it('should not error when a MongoDB find query contains {{ }} interpolation', () => {
        context.config = {
          operation: 'find',
          collection: 'users',
          query: '{"userId": {{ $json.id }}}'
        };

        NodeSpecificValidators.validateMongoDB(context);

        const queryErrors = context.errors.filter(e => e.message === 'Query must be valid JSON');
        expect(queryErrors).toHaveLength(0);
      });

      it('should not error when Set jsonOutput is an n8n expression', () => {
        context.config = {
          jsonOutput: '={{ $json.data }}'
        };

        NodeSpecificValidators.validateSet(context);

        const jsonErrors = context.errors.filter(e => e.property === 'jsonOutput' && e.type === 'syntax_error');
        expect(jsonErrors).toHaveLength(0);
      });

      it('should not error when Set jsonOutput contains {{ }} interpolation', () => {
        context.config = {
          jsonOutput: '{"name": "{{ $json.name }}", "count": {{ $json.count }}}'
        };

        NodeSpecificValidators.validateSet(context);

        const jsonErrors = context.errors.filter(e => e.property === 'jsonOutput' && e.type === 'syntax_error');
        expect(jsonErrors).toHaveLength(0);
      });

      it('should still error on genuinely invalid JSON in Set jsonOutput', () => {
        context.config = {
          jsonOutput: '{invalid'
        };

        NodeSpecificValidators.validateSet(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          type: 'syntax_error',
          property: 'jsonOutput'
        }));
      });
    });

    describe('code input-reference warning', () => {
      it('should not warn when code references input via $(...)', () => {
        context.config = {
          language: 'javaScript',
          jsCode: "const data = $('Get Activity').first().json;\nreturn [{json: data}];"
        };

        NodeSpecificValidators.validateCode(context);

        const inputWarnings = context.warnings.filter(w => w.message === 'Code doesn\'t reference input data');
        expect(inputWarnings).toHaveLength(0);
      });

      it('should not warn when code uses workflow static data', () => {
        context.config = {
          language: 'javaScript',
          jsCode: "const s = $getWorkflowStaticData('global');\ns.counter = (s.counter || 0) + 1;\nreturn [{json: {counter: s.counter}}];"
        };

        NodeSpecificValidators.validateCode(context);

        const inputWarnings = context.warnings.filter(w => w.message === 'Code doesn\'t reference input data');
        expect(inputWarnings).toHaveLength(0);
      });

      it('should not warn when code references workflow context variables', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const runId = $execution.id;\nreturn [{json: {runId, startedAt: new Date().toISOString()}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const inputWarnings = context.warnings.filter(w => w.message === 'Code doesn\'t reference input data');
        expect(inputWarnings).toHaveLength(0);
      });

      it('should emit the no-input warning with best_practice type so profiles can gate it', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const result = Math.random(); return [{json: {result}}];'
        };

        NodeSpecificValidators.validateCode(context);

        expect(context.warnings).toContainEqual(expect.objectContaining({
          type: 'best_practice',
          message: 'Code doesn\'t reference input data'
        }));
      });

      it('should warn when input patterns appear only inside string literals', () => {
        context.config = {
          language: 'javaScript',
          jsCode: 'const note = "this code never reads $json or $input directly";\nreturn [{json: {note, id: Math.random()}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const inputWarnings = context.warnings.filter(w => w.message === 'Code doesn\'t reference input data');
        expect(inputWarnings).toHaveLength(1);
      });

      it('should not warn when input is referenced inside template-literal interpolation', () => {
        context.config = {
          language: 'javaScript',
          // eslint-disable-next-line no-template-curly-in-string
          jsCode: 'const greeting = `Hello ${$json.name}, welcome back to the workflow`;\nreturn [{json: {greeting}}];'
        };

        NodeSpecificValidators.validateCode(context);

        const inputWarnings = context.warnings.filter(w => w.message === 'Code doesn\'t reference input data');
        expect(inputWarnings).toHaveLength(0);
      });
    });

    describe('Google Sheets read does not require range', () => {
      it('should not error when a read operation has no range', () => {
        context.config = {
          operation: 'read',
          sheetId: '1234567890'
        };

        NodeSpecificValidators.validateGoogleSheets(context);

        const rangeErrors = context.errors.filter(e => e.property === 'range');
        expect(rangeErrors).toHaveLength(0);
      });

      it('should still require range or columns mapping for append', () => {
        context.config = {
          operation: 'append',
          sheetId: '1234567890'
        };

        NodeSpecificValidators.validateGoogleSheets(context);

        expect(context.errors).toContainEqual(expect.objectContaining({
          property: 'range',
          message: 'Range or columns mapping is required for append operation'
        }));
      });
    });
  });
});
